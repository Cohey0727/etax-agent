/**
 * securityHardening.test.ts — セキュリティ・プライバシー・マルチテナント分離の単体・HTTP 検証（DB不要）。
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { buildLedgerCsv } from "@etax/shared";
import { captureEnv, createTempDir } from "./testEnv";
import { createLlmClient } from "../src/gateways/llmGateway";
import {
  assertValidStorageKey,
  createStorageClient,
  StorageError,
} from "../src/gateways/storageGateway";
import { loadAgentConfig, serverDataDir } from "../src/lib/config";
import { decryptField, encryptField } from "../src/lib/encryption";
import { formatSafeDbError } from "../src/lib/errors";
import { isPrivateIp } from "../src/lib/ssrfGuard";
import { matchesMagicBytes } from "../src/lib/uploadTypes";
import {
  readStoredSystemOneSettings,
  saveSystemOneSettings,
} from "../src/repositories/systemOneSettingsRepository";
import { RegisterRequestSchema } from "../src/schemas/auth";
import { dispatchMcpTool } from "../src/services/mcp/mcpTools";
import { requiresSessionCredential } from "../src/services/auth/authSession";
import { isAllowedCheckoutRedirectUrl } from "../src/usecases/createBillingCheckout";
import "../src/app";

const restoreEnv = captureEnv([
  "DATABASE_URL",
  "ETAX_ENCRYPTION_KEY",
  "ETAX_DATA_DIR",
  "ETAX_AUTH_MODE",
]);
const tempDir = createTempDir("etax-sec-test-");
process.env.ETAX_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");
process.env.ETAX_DATA_DIR = tempDir.dir;
delete process.env.ETAX_AUTH_MODE;

const pngBytes = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);
const pdfBytes = new Uint8Array(Buffer.from("%PDF-1.4\n%%EOF\n"));

type AppFetch = (req: Request) => Promise<Response>;
let appFetch: AppFetch;

beforeAll(async () => {
  delete process.env.DATABASE_URL;
  const mod = await import("../src/index");
  appFetch = mod.default.fetch as AppFetch;
});

afterAll(() => {
  restoreEnv();
  tempDir.cleanup();
});

describe("ストレージ署名・上書き禁止・キー検証・マジックバイト", () => {
  test("署名なしの PUT /api/files/content/* を拒否する", async () => {
    const fileId = crypto.randomUUID();
    const res = await appFetch(
      new Request(`http://localhost/api/files/content/receipts/${fileId}`, {
        method: "PUT",
        headers: { "Content-Type": "image/png" },
        body: pngBytes,
      }),
    );
    expect(res.status).toBe(403);
  });

  test("署名付き URL での初回アップロードは成功し、2回目（上書き）は 409 で拒否する", async () => {
    const presign = await appFetch(
      new Request("http://localhost/api/files/presign-upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contentType: "image/png" }),
      }),
    );
    expect(presign.status).toBe(200);
    const { uploadUrl } = (await presign.json()) as { uploadUrl: string };

    const first = await appFetch(
      new Request(`http://localhost${uploadUrl}`, {
        method: "PUT",
        headers: { "Content-Type": "image/png" },
        body: pngBytes,
      }),
    );
    expect(first.status).toBe(200);

    const overwrite = await appFetch(
      new Request(`http://localhost${uploadUrl}`, {
        method: "PUT",
        headers: { "Content-Type": "image/png" },
        body: pngBytes,
      }),
    );
    expect(overwrite.status).toBe(409);
  });

  test("Content-Type を偽装した HTML / テキスト実体のアップロードをマジックバイト検証で拒否する", async () => {
    const presign = await appFetch(
      new Request("http://localhost/api/files/presign-upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contentType: "image/png" }),
      }),
    );
    const { uploadUrl } = (await presign.json()) as { uploadUrl: string };
    const spoofed = await appFetch(
      new Request(`http://localhost${uploadUrl}`, {
        method: "PUT",
        headers: { "Content-Type": "image/png" },
        body: "<script>alert(1)</script>",
      }),
    );
    expect(spoofed.status).toBe(400);

    const mcpSpoofed = await dispatchMcpTool("upload_file", {
      content_base64: Buffer.from("<script>alert(1)</script>").toString("base64"),
      content_type: "image/png",
    });
    expect(mcpSpoofed.isError).toBe(true);
  });

  test("matchesMagicBytes は JPEG/PNG/GIF/WebP/PDF の正当なヘッダのみ許可する", () => {
    expect(matchesMagicBytes(pngBytes, "image/png")).toBe(true);
    expect(matchesMagicBytes(pdfBytes, "application/pdf")).toBe(true);
    expect(matchesMagicBytes(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]), "image/jpeg")).toBe(true);
    expect(matchesMagicBytes(new Uint8Array(Buffer.from("GIF89a")), "image/gif")).toBe(true);
    expect(matchesMagicBytes(new Uint8Array(Buffer.from("RIFF1234WEBP")), "image/webp")).toBe(true);
    expect(matchesMagicBytes(new Uint8Array(Buffer.from("<html>")), "image/png")).toBe(false);
    expect(matchesMagicBytes(pngBytes, "application/pdf")).toBe(false);
  });

  test("assertValidStorageKey と S3 ドライバがパストラバーサルを拒否する", async () => {
    expect(() => assertValidStorageKey("receipts/../fixed-assets/abc")).toThrow(StorageError);
    expect(() => assertValidStorageKey("/etc/passwd")).toThrow(StorageError);
    expect(() => assertValidStorageKey("receipts//abc")).toThrow(StorageError);
    const s3 = createStorageClient({
      driver: "s3",
      filesDir: "",
      configured: true,
      s3: {
        endpoint: "http://127.0.0.1:3900",
        internalEndpoint: "http://127.0.0.1:3900",
        region: "garage",
        bucket: "test",
        accessKeyId: "k",
        secretAccessKey: "s",
      },
    });
    await expect(s3.download("receipts/../secret")).rejects.toBeInstanceOf(StorageError);
  });
});

describe("SSRF・暗号化・秘密情報・CSV インジェクション対策", () => {
  test("llmGateway は HTTP リダイレクトを追わない", async () => {
    let targetHits = 0;
    const target = Bun.serve({
      port: 0,
      hostname: "127.0.0.1",
      fetch: () => {
        targetHits += 1;
        return Response.json({ choices: [{ message: { content: "leaked" } }] });
      },
    });
    const redirector = Bun.serve({
      port: 0,
      hostname: "127.0.0.1",
      fetch: () =>
        new Response(null, {
          status: 307,
          headers: { Location: `http://127.0.0.1:${target.port}/chat/completions` },
        }),
    });
    try {
      const client = createLlmClient({
        ...loadAgentConfig(),
        schema: "openai",
        baseUrl: `http://127.0.0.1:${redirector.port}`,
        apiKey: "sk-test",
        requireKey: () => "sk-test",
      });
      await expect(client.chat([{ role: "user", content: "hi" }])).rejects.toThrow();
      expect(targetHits).toBe(0);
    } finally {
      redirector.stop(true);
      target.stop(true);
    }
  });

  test("isPrivateIp は Teredo / Discard / IETF Protocol 予約レンジも拒否する", () => {
    expect(isPrivateIp("192.0.0.1")).toBe(true);
    expect(isPrivateIp("2001:0::1")).toBe(true);
    expect(isPrivateIp("100::1")).toBe(true);
  });

  test("decryptField は短縮された認証タグや不正な IV 長を拒否する", () => {
    const encrypted = encryptField("123456789012");
    const [, , ivB64, tagB64, ctB64] = encrypted.split(":");
    // 4 バイトに短縮した認証タグを拒否すること
    const shortTag = Buffer.from(tagB64!, "base64").subarray(0, 4).toString("base64");
    expect(() => decryptField(`enc:v1:${ivB64}:${shortTag}:${ctB64}`)).toThrow();
    // 不正長の IV を拒否すること
    const shortIv = Buffer.from(ivB64!, "base64").subarray(0, 8).toString("base64");
    expect(() => decryptField(`enc:v1:${shortIv}:${tagB64}:${ctB64}`)).toThrow();
  });

  test("systemOneSettingsRepository は API キーを暗号化してディスクへ保存する", async () => {
    await saveSystemOneSettings({ baseUrl: "https://example.com", apiKey: "sk-systemone-secret" });
    const raw = readFileSync(join(serverDataDir(), "systemone-settings.json"), "utf8");
    expect(raw).not.toContain("sk-systemone-secret");
    expect(raw).toContain("enc:v1:");
    const loaded = await readStoredSystemOneSettings();
    expect(loaded.apiKey).toBe("sk-systemone-secret");
  });

  test("buildLedgerCsv は先頭改行・先頭空白つきの数式インジェクションも無害化する", () => {
    const csv = buildLedgerCsv([
      {
        date: "2025-01-01",
        fiscal_year: 2025,
        description: "\n=CMD()",
        counterparty: " =1+1",
        amount: -1000,
        category: "雑費",
        income_type: "business",
        tax_category: "課対仕入10%",
        account: "現金",
      },
    ]);
    expect(csv).toContain(`"'\n=CMD()"`);
    expect(csv).toContain(",' =1+1,");
  });
});

describe("認証・課金・CSRF・セキュリティヘッダ強化", () => {
  test("全応答に基本セキュリティヘッダが付与され、機微エンドポイントには Cache-Control: no-store が付く", async () => {
    const health = await appFetch(new Request("http://localhost/api/health"));
    expect(health.headers.get("x-content-type-options")).toBe("nosniff");
    expect(health.headers.get("x-frame-options")).toBe("DENY");
    expect(health.headers.get("referrer-policy")).toBe("no-referrer");

    const authCfg = await appFetch(new Request("http://localhost/api/auth/config"));
    expect(authCfg.headers.get("cache-control")).toContain("no-store");
  });

  test("/mcp も他オリジンからの更新系ブラウザリクエストを CSRF 対策で 403 拒否する", async () => {
    const res = await appFetch(
      new Request("http://localhost/mcp", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "https://evil.example",
        },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
      }),
    );
    expect(res.status).toBe(403);
  });

  test("Checkout リダイレクト URL は同一オリジンのみ許可し外部ドメインを拒否する", () => {
    expect(
      isAllowedCheckoutRedirectUrl(
        "https://app.example.com/settings?ok=1",
        "https://app.example.com",
      ),
    ).toBe(true);
    expect(
      isAllowedCheckoutRedirectUrl("https://evil.example.com/phish", "https://app.example.com"),
    ).toBe(false);
    expect(isAllowedCheckoutRedirectUrl("javascript:alert(1)", "https://app.example.com")).toBe(
      false,
    );
    expect(requiresSessionCredential("/api/billing/checkout")).toBe(true);
  });

  test("パスワード長の上限（1024文字）を超える登録入力を拒否する", () => {
    const tooLong = RegisterRequestSchema.safeParse({
      email: "user@example.com",
      password: "a".repeat(1025),
    });
    expect(tooLong.success).toBe(false);
  });

  test("formatSafeDbError は SQL 文やバインド値を出さずにコードと制約名だけを残す", () => {
    const cause = Object.assign(new Error("duplicate key value violates unique constraint"), {
      code: "23505",
      constraint: "users_email_unique",
    });
    const wrapped = new Error("Failed query: insert into users values ('secret@example.com')", {
      cause,
    });
    const formatted = formatSafeDbError(wrapped);
    expect(formatted).toContain("code=23505");
    expect(formatted).toContain("constraint=users_email_unique");
    expect(formatted).not.toContain("secret@example.com");
    expect(formatted).not.toContain("insert into");
  });

  test("DB 未設定時の GET /api/health は 200 で dbReady=true を返す", async () => {
    const res = await appFetch(new Request("http://localhost/api/health"));
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.ok).toBe(true);
    expect(body.dbConfigured).toBe(false);
    expect(body.dbReady).toBe(true);
  });
});
