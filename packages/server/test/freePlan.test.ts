/**
 * freePlan.test.ts — 無料プラン3形態（セルフホスト／匿名／BYOK）の検証。
 *
 * - 匿名: 発行フロー、AIチャット・画像・e-Tax の API ゲート、MCP は利用可能
 * - BYOK: 設定の保存（暗号化）と読み戻し、画像ゲート、キー解決の優先順位
 * - セルフホスト: ETAX_DEPLOYMENT_MODE=selfhost で e-Tax が API / MCP とも無効
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { sql } from "drizzle-orm";
import { createTestDb } from "./testDb";
import { createUser } from "../src/repositories/userRepository";
import {
  readStoredAgentSettings,
  saveAgentSettings,
} from "../src/repositories/agentSettingsRepository";
import { resolveAgentConfig } from "../src/services/agent/resolveAgentConfig";
import { runWithTenant } from "../src/lib/tenantContext";
import { dispatchMcpTool } from "../src/services/mcp/mcpTools";

const testDatabaseUrl =
  process.env.TEST_DATABASE_URL ?? "postgres://etax:etax@127.0.0.1:5432/etaxagent_test";
process.env.DATABASE_URL = testDatabaseUrl;
// 暗号化保存の検証のため、保存時暗号化キーを有効にする（未設定だと平文保存になる仕様）
process.env.ETAX_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");

const savedEnv = {
  ETAX_AUTH_MODE: process.env.ETAX_AUTH_MODE,
  ETAX_DEPLOYMENT_MODE: process.env.ETAX_DEPLOYMENT_MODE,
  STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY,
  STRIPE_PRICE_ID: process.env.STRIPE_PRICE_ID,
};

afterAll(() => {
  for (const [key, value] of Object.entries(savedEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

type AppFetch = (req: Request) => Promise<Response>;
let appFetch: AppFetch;

beforeAll(async () => {
  const mod = await import("../src/index");
  appFetch = mod.default.fetch as AppFetch;
  await createTestDb();
});

async function req(
  path: string,
  init: { method?: string; json?: unknown; token?: string } = {},
): Promise<{ status: number; body: Record<string, unknown> }> {
  const headers: Record<string, string> = {};
  if (init.json !== undefined) headers["Content-Type"] = "application/json";
  if (init.token) headers["Authorization"] = `Bearer ${init.token}`;
  const res = await appFetch(
    new Request(`http://localhost${path}`, {
      method: init.method ?? "GET",
      headers,
      body: init.json !== undefined ? JSON.stringify(init.json) : undefined,
    }),
  );
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { status: res.status, body };
}

async function startAnonymous(): Promise<string> {
  process.env.ETAX_AUTH_MODE = "required";
  delete process.env.ETAX_DEPLOYMENT_MODE;
  const r = await req("/api/auth/anonymous", { method: "POST", json: {} });
  expect(r.status).toBe(200);
  const user = r.body["user"] as Record<string, unknown>;
  expect(user["anonymous"]).toBe(true);
  const capabilities = user["capabilities"] as Record<string, unknown>;
  expect(capabilities["image_upload"]).toBe(false);
  expect(capabilities["agent_chat"]).toBe(false);
  expect(capabilities["etax_linkage"]).toBe(false);
  return r.body["token"] as string;
}

describe("匿名利用", () => {
  test("匿名ユーザーは AIチャット・e-Tax・画像が API で拒否され、通常 API は使える", async () => {
    const token = await startAnonymous();

    const chat = await req("/api/agent/chat", {
      method: "POST",
      token,
      json: { message: "こんにちは" },
    });
    expect(chat.status).toBe(403);

    const etax = await req("/api/etax/export-xtx", {
      method: "POST",
      token,
      json: { year: 2026 },
    });
    expect(etax.status).toBe(403);

    const analyze = await req("/api/receipts/analyze", {
      method: "POST",
      token,
      json: { imageData: "aGVsbG8=", mimeType: "image/png" },
    });
    expect(analyze.status).toBe(403);

    const transactions = await req("/api/transactions", { token });
    expect(transactions.status).toBe(200);
  });

  test("匿名でも MCP の通常ツールは使え、agent_chat と XTX は拒否される", async () => {
    const db = await createTestDb();
    const user = await createUser(db, "free-plan-mcp@example.com", "password-123");
    // 匿名フラグ付きのテナントで直接ディスパッチする（HTTP の匿名発行と等価の状態）
    const { createAnonymousUser } = await import("../src/repositories/userRepository");
    const anon = await createAnonymousUser(db);

    const aggregate = await runWithTenant(anon.id, () => dispatchMcpTool("aggregate_year", { year: 2026 }), {
      anonymous: true,
    });
    expect(aggregate.isError ?? false).toBe(false);

    const chat = await runWithTenant(anon.id, () => dispatchMcpTool("agent_chat", { message: "hi" }), {
      anonymous: true,
    });
    expect(chat.isError).toBe(true);

    const xtx = await runWithTenant(anon.id, () => dispatchMcpTool("export_xtx", { year: 2026 }), {
      anonymous: true,
    });
    expect(xtx.isError).toBe(true);
    expect(user.id).toBeGreaterThan(0);
  });
});

describe("BYOK（トークン持ち込み）", () => {
  test("APIキーは暗号化して保存され、平文では返らない", async () => {
    const db = await createTestDb();
    const user = await createUser(db, "free-plan-byok@example.com", "password-123");

    await saveAgentSettings(
      db,
      {
        baseUrl: "https://openrouter.ai/api/v1",
        model: "openai/gpt-4o-mini",
        apiKey: "sk-or-test-key-12345",
      },
      user.id,
    );
    const saved = await readStoredAgentSettings(db, user.id);
    expect(saved.apiKey).toBe("sk-or-test-key-12345");
    expect(saved.baseUrl).toBe("https://openrouter.ai/api/v1");

    // DB の生の行には平文が含まれない
    const rows = (await db.execute(
      sql`SELECT api_key FROM user_agent_settings WHERE owner_user_id = ${user.id}`,
    )) as unknown as { rows: { api_key: string | null }[] };
    expect(rows.rows[0]?.api_key).not.toContain("sk-or-test-key-12345");
  });

  test("キー解決はリクエスト上書き → サーバー保存 → 環境変数の順", async () => {
    const db = await createTestDb();
    const user = await createUser(db, "free-plan-resolve@example.com", "password-123");
    await saveAgentSettings(db, { apiKey: "saved-key", model: "saved-model" }, user.id);

    const resolved = await runWithTenant(user.id, () =>
      resolveAgentConfig({ apiKey: "override-key" }),
    );
    expect(resolved.apiKey).toBe("override-key");
    expect(resolved.model).toBe("saved-model");

    const fromSaved = await runWithTenant(user.id, () => resolveAgentConfig());
    expect(fromSaved.apiKey).toBe("saved-key");
  });

  test("SaaS で自分のキーを使うユーザーは画像アップロードが拒否される", async () => {
    process.env.ETAX_AUTH_MODE = "required";
    process.env.STRIPE_SECRET_KEY = "sk_test_dummy";
    process.env.STRIPE_PRICE_ID = "price_dummy";
    delete process.env.ETAX_DEPLOYMENT_MODE;
    const db = await createTestDb();
    const user = await createUser(db, "free-plan-byok-gate@example.com", "password-123");
    await saveAgentSettings(db, { apiKey: "sk-or-own-key" }, user.id);

    const analyze = await runWithTenant(user.id, () =>
      dispatchMcpTool("analyze_receipt", { imageData: "aGVsbG8=", mimeType: "image/png" }),
    );
    expect(analyze.isError).toBe(true);
    expect(analyze.content[0]?.text).toContain("画像");
  });
});

describe("セルフホスト", () => {
  test("ETAX_DEPLOYMENT_MODE=selfhost で e-Tax が API・MCP とも無効になる", async () => {
    delete process.env.ETAX_AUTH_MODE;
    process.env.ETAX_DEPLOYMENT_MODE = "selfhost";
    try {
      const etax = await req("/api/etax/export-xtx", { method: "POST", json: { year: 2026 } });
      expect(etax.status).toBe(403);
      expect(String(etax.body["error"])).toContain("セルフホスト");

      const db = await createTestDb();
      const user = await createUser(db, "free-plan-selfhost@example.com", "password-123");
      const xtx = await runWithTenant(user.id, () => dispatchMcpTool("export_xtx", { year: 2026 }));
      expect(xtx.isError).toBe(true);
      expect(xtx.content[0]?.text).toContain("セルフホスト");
    } finally {
      delete process.env.ETAX_DEPLOYMENT_MODE;
    }
  });
});
