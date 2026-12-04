/**
 * receiptRegister.test.ts — 証憑の読み取り結果の登録（REST / MCP）と、
 * 無料利用での領収書解析が軽量 OCR の候補抽出になることの検証。
 *
 * SaaS（認証必須＋課金有効）では、Pro でもトークン持ち込みでもない
 * 無料利用は、サーバー側 AI の自動判定が使えない。その場合:
 *   - analyze_receipt は OCR 候補（extractionSource: "ocr"）を返す。
 *   - 利用者側の AI が読み取った値は register_receipt（REST は
 *     /api/receipts/register）で証憑台帳へ登録できる。
 * OCR は同梱の学習データで実走させる（モックにしない）。
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import sharp from "sharp";
import { join } from "node:path";
import { createTestDb } from "./testDb";
import { createTempDir } from "./testEnv";
import { Db } from "../src/lib/db";
import { runWithTenant } from "../src/lib/tenantContext";
import { createApiKey, createUser } from "../src/repositories/userRepository";
import { dispatchMcpTool } from "../src/services/mcp/mcpTools";

const testDatabaseUrl =
  process.env.TEST_DATABASE_URL ?? "postgres://etax:etax@127.0.0.1:5432/etaxagent_test";
process.env.DATABASE_URL = testDatabaseUrl;
process.env.ETAX_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");

const savedEnv = {
  ETAX_AUTH_MODE: process.env.ETAX_AUTH_MODE,
  STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY,
  STRIPE_PRICE_ID: process.env.STRIPE_PRICE_ID,
  ETAX_DATA_DIR: process.env.ETAX_DATA_DIR,
  AGENT_API_KEY: process.env.AGENT_API_KEY,
};
process.env.ETAX_AUTH_MODE = "required";
process.env.STRIPE_SECRET_KEY = "sk_test_dummy";
process.env.STRIPE_PRICE_ID = "price_dummy";
delete process.env.AGENT_API_KEY;

let cleanupDataDir: (() => void) | null = null;

afterAll(() => {
  for (const [key, value] of Object.entries(savedEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  cleanupDataDir?.();
});

type AppFetch = (req: Request) => Promise<Response>;
let appFetch: AppFetch;
let fixtureBase64: string;
let fixtureBytes: Uint8Array;
let db: Db;

beforeAll(async () => {
  const tmp = createTempDir("etax-receipt-register-");
  cleanupDataDir = tmp.cleanup;
  process.env.ETAX_DATA_DIR = tmp.dir;
  const mod = await import("../src/index");
  appFetch = mod.default.fetch as AppFetch;
  const fixture = await readFile(join(import.meta.dir, "fixtures", "receipt-ocr.png"));
  fixtureBytes = new Uint8Array(fixture);
  fixtureBase64 = fixture.toString("base64");
  db = await createTestDb();
});

async function req(
  path: string,
  init: { method?: string; json?: unknown; token?: string; body?: Uint8Array; contentType?: string } = {},
): Promise<{ status: number; body: Record<string, unknown> }> {
  const headers: Record<string, string> = {};
  if (init.json !== undefined) headers["Content-Type"] = "application/json";
  if (init.contentType) headers["Content-Type"] = init.contentType;
  if (init.token) headers["Authorization"] = `Bearer ${init.token}`;
  const res = await appFetch(
    new Request(`http://localhost${path}`, {
      method: init.method ?? "GET",
      headers,
      body: init.json !== undefined ? JSON.stringify(init.json) : init.body,
    }),
  );
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { status: res.status, body };
}

/** テストユーザーを作り、その API キー（REST 認証用）を返す。 */
async function registerUser(email: string): Promise<string> {
  const user = await createUser(db, email, "password-123");
  const { key } = await createApiKey(db, user.id, "receipt-register-test");
  return key;
}

/** 署名付きURLで領収書画像をアップロードし、fileId を返す。 */
async function uploadFixture(token: string): Promise<string> {
  const presign = await req("/api/files/presign-upload", {
    method: "POST",
    token,
    json: { contentType: "image/png" },
  });
  expect(presign.status).toBe(200);
  const fileId = presign.body["fileId"] as string;
  const uploadUrl = presign.body["uploadUrl"] as string;
  const put = await req(uploadUrl.replace(/^https?:\/\/[^/]+/, ""), {
    method: "PUT",
    token,
    body: fixtureBytes,
    contentType: "image/png",
  });
  expect(put.status).toBe(200);
  return fileId;
}

describe("証憑の読み取り結果の登録（REST）", () => {
  test("アップロード済み画像へ読み取り結果を登録し、証憑一覧に出る", async () => {
    const token = await registerUser("receipt-register@example.com");
    const fileId = await uploadFixture(token);
    const registered = await req("/api/receipts/register", {
      method: "POST",
      token,
      json: {
        fileId,
        date: "2026-12-01",
        amount: 3480,
        payee: "テスト商店",
        description: "文房具 1,200円 書籍 2,280円",
        category: "消耗品費",
      },
    });
    expect(registered.status).toBe(200);
    const receipt = registered.body["receipt"] as {
      extracted: {
        date: string;
        amount: number;
        payee: string;
        extractionSource: string;
        classification: { account: string };
      };
    };
    expect(receipt.extracted.date).toBe("2026-12-01");
    expect(receipt.extracted.amount).toBe(3480);
    expect(receipt.extracted.payee).toBe("テスト商店");
    expect(receipt.extracted.extractionSource).toBe("manual");
    expect(receipt.extracted.classification.account).toBe("消耗品費");

    const list = await req("/api/receipts", { token });
    expect(list.status).toBe(200);
    expect((list.body["receipts"] as unknown[]).length).toBe(1);
  });

  test("実在しない日付は 400、未アップロードの fileId は 404", async () => {
    const token = await registerUser("receipt-register-errors@example.com");
    const fileId = await uploadFixture(token);
    const badDate = await req("/api/receipts/register", {
      method: "POST",
      token,
      json: { fileId, date: "2026-13-40", amount: 100, payee: "x", description: "y" },
    });
    expect(badDate.status).toBe(400);
    const missing = await req("/api/receipts/register", {
      method: "POST",
      token,
      json: {
        fileId: "123e4567-e89b-12d3-a456-426614174999",
        date: "2026-12-01",
        amount: 100,
        payee: "x",
        description: "y",
      },
    });
    expect(missing.status).toBe(404);
  });
});

describe("証憑の読み取り結果の登録（MCP）と OCR 候補", () => {
  let userId: number;

  beforeAll(async () => {
    userId = (await createUser(db, "receipt-mcp@example.com", "password-123")).id;
  });

  const asUser = <T>(fn: () => Promise<T>): Promise<T> => runWithTenant(userId, fn);

  test("upload_receipt → register_receipt で台帳に登録できる", async () => {
    const uploaded = await asUser(() =>
      dispatchMcpTool("upload_receipt", { content_base64: fixtureBase64, content_type: "image/png" }),
    );
    expect(uploaded.isError ?? false).toBe(false);
    const fileId = (JSON.parse(uploaded.content[0]?.text ?? "{}") as { file_id: string }).file_id;
    const registered = await asUser(() =>
      dispatchMcpTool("register_receipt", {
        file_id: fileId,
        date: "2026-12-01",
        amount: 3480,
        payee: "テスト商店",
        description: "文房具 1,200円 書籍 2,280円",
        category: "消耗品費",
      }),
    );
    expect(registered.isError ?? false).toBe(false);
    const body = JSON.parse(registered.content[0]?.text ?? "{}") as {
      receipt: { extracted: { extractionSource: string; amount: number } };
    };
    expect(body.receipt.extracted.extractionSource).toBe("manual");
    expect(body.receipt.extracted.amount).toBe(3480);
  });

  test(
    "無料利用の analyze_receipt は OCR 候補を返す（実 OCR・同梱データ）",
    async () => {
      const result = await asUser(() =>
        dispatchMcpTool("analyze_receipt", { image_base64: fixtureBase64, mime_type: "image/png" }),
      );
      expect(result.isError ?? false).toBe(false);
      const body = JSON.parse(result.content[0]?.text ?? "{}") as {
        extractionSource: string;
        date: string | null;
        amount: number | null;
        payee: string;
      };
      expect(body.extractionSource).toBe("ocr");
      expect(body.date).toBe("2026-12-01");
      expect(body.amount).toBe(3480);
      expect(body.payee).toContain("テスト商店");
    },
    90_000,
  );

  test(
    "無料利用の analyze_receipt は OCR が失敗する画像でもエラーにせず抽出なしを返す",
    async () => {
      // PNG のマジックバイトだけを持つ破損データ（画像としては復号できない）。
      // 画像の解決（形式検査・圧縮）は素通りし、OCR の段で初めて失敗する。
      const corruptBase64 = Buffer.from([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
        ...new Array(64).fill(0),
      ]).toString("base64");
      const result = await asUser(() =>
        dispatchMcpTool("analyze_receipt", { image_base64: corruptBase64, mime_type: "image/png" }),
      );
      expect(result.isError ?? false).toBe(false);
      const body = JSON.parse(result.content[0]?.text ?? "{}") as {
        extractionSource: string;
        date: string | null;
        amount: number | null;
        payee: string;
        description: string;
      };
      expect(body.extractionSource).toBe("ocr");
      expect(body.date).toBeNull();
      expect(body.amount).toBeNull();
      expect(body.payee).toBe("");
      expect(body.description).toBe("");
    },
    90_000,
  );

  test(
    "無料利用の analyze_receipt は文字のない画像で抽出なしを返す",
    async () => {
      const blankBase64 = (
        await sharp({
          create: { width: 200, height: 200, channels: 3, background: { r: 255, g: 255, b: 255 } },
        })
          .png()
          .toBuffer()
      ).toString("base64");
      const result = await asUser(() =>
        dispatchMcpTool("analyze_receipt", { image_base64: blankBase64, mime_type: "image/png" }),
      );
      expect(result.isError ?? false).toBe(false);
      const body = JSON.parse(result.content[0]?.text ?? "{}") as {
        extractionSource: string;
        date: string | null;
        amount: number | null;
        payee: string;
      };
      expect(body.extractionSource).toBe("ocr");
      expect(body.date).toBeNull();
      expect(body.amount).toBeNull();
      expect(body.payee).toBe("");
    },
    90_000,
  );
});
