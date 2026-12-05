/**
 * freePlan.test.ts — プラン（セルフホスト／無料／Pro）と機能（匿名利用／
 * トークン持ち込み）の検証。
 *
 * - 匿名: 発行フロー、AI 機能（チャット・画像の自動判定）の API ゲート、
 *   画像アップロード・XTX 生成・MCP は利用可能
 * - BYOK: 設定の保存（暗号化）と読み戻し、キー解決の優先順位、画像は利用可能
 * - セルフホスト: XTX の生成と画像アップロードが利用可能
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { sql } from "drizzle-orm";
import { emptyDeductionInputs, emptyTaxCreditInputs } from "@etax/shared";
import { createTestDb } from "./testDb";
import { createUser } from "../src/repositories/userRepository";
import {
  readStoredAgentSettings,
  saveAgentSettings,
} from "../src/repositories/agentSettingsRepository";
import { resolveAgentConfig } from "../src/services/agent/resolveAgentConfig";
import { resolveCapabilities } from "../src/lib/accessProfile";
import { runWithTenant } from "../src/lib/tenantContext";
import { dispatchMcpTool } from "../src/services/mcp/mcpTools";
import "../src/app";

const testDatabaseUrl =
  process.env.TEST_DATABASE_URL ?? "postgres://etax:etax@127.0.0.1:5432/etaxagent_test";
process.env.DATABASE_URL = testDatabaseUrl;
// 暗号化保存の検証のため、保存時暗号化キーを有効にする（未設定だと平文保存になる仕様）
process.env.ETAX_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");

const savedEnv = {
  ETAX_AUTH_MODE: process.env.ETAX_AUTH_MODE,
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
  init: {
    method?: string;
    json?: unknown;
    token?: string;
    body?: Uint8Array;
    contentType?: string;
  } = {},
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

/** 1x1 PNG（画像アップロードの検証用）。 */
const PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=";
const pngBytes = new Uint8Array(Buffer.from(PNG_BASE64, "base64"));

/** XTX 生成の検証に使う納税者情報（ダミー値）。 */
const sampleTaxpayer = {
  name: "テスト太郎",
  name_kana: "テストタロウ",
  zip_code: "1000001",
  address: "東京都千代田区千代田1-1",
  address_line2: "",
  birth_date: "1980-04-01",
  phone: "090-0000-0000",
  tax_office_name: "麹町",
  tax_office_code: "01001",
  my_number: "",
  user_id: "1234567890123456",
  occupation: "システムエンジニア",
  shop_name: "",
  jan1_address: "",
};

/** REST の XTX 出力リクエスト（最小構成）。 */
const xtxRequest = {
  year: 2025,
  amendment: false,
  submission_date: "2026-03-10",
  taxpayer: sampleTaxpayer,
  transactions: [],
  deductions: emptyDeductionInputs,
  tax_credits: emptyTaxCreditInputs,
  filing_type: "blue65",
  withholding_tax: 0,
  prepaid_tax: 0,
  original_third_period_tax: null,
};

async function startAnonymous(): Promise<string> {
  process.env.ETAX_AUTH_MODE = "required";
  const r = await req("/api/auth/anonymous", { method: "POST", json: {} });
  expect(r.status).toBe(200);
  const user = r.body["user"] as Record<string, unknown>;
  expect(user["anonymous"]).toBe(true);
  const capabilities = user["capabilities"] as Record<string, unknown>;
  expect(capabilities["image_upload"]).toBe(true);
  expect(capabilities["agent_chat"]).toBe(false);
  return r.body["token"] as string;
}

describe("匿名利用", () => {
  test("匿名ユーザーは AI 機能が API で拒否され、画像アップロード・XTX 生成と通常 API は使える", async () => {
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
      json: xtxRequest,
    });
    expect(etax.status).toBe(200);
    expect(String(etax.body["xtx"])).toContain("<?xml");

    // 画像アップロード（保存）は匿名でも使える
    const presign = await req("/api/files/presign-upload", {
      method: "POST",
      token,
      json: { contentType: "image/png" },
    });
    expect(presign.status).toBe(200);
    const uploadUrl = presign.body["uploadUrl"] as string;
    expect(uploadUrl).toContain(`receipts/${presign.body["fileId"] as string}`);
    const put = await req(uploadUrl, {
      method: "PUT",
      token,
      body: pngBytes,
      contentType: "image/png",
    });
    expect(put.status).toBe(200);

    // 画像の自動判定（AI）は匿名では拒否される
    const analyze = await req("/api/receipts/analyze", {
      method: "POST",
      token,
      json: { imageData: "aGVsbG8=", mimeType: "image/png" },
    });
    expect(analyze.status).toBe(403);

    const transactions = await req("/api/transactions", { token });
    expect(transactions.status).toBe(200);
  });

  test("匿名でも MCP の通常ツールと XTX 生成は使え、agent_chat は拒否される", async () => {
    const db = await createTestDb();
    const user = await createUser(db, "free-plan-mcp@example.com", "password-123");
    // 匿名フラグ付きのテナントで直接ディスパッチする（HTTP の匿名発行と等価の状態）
    const { createAnonymousUser } = await import("../src/repositories/userRepository");
    const anon = await createAnonymousUser(db);

    const aggregate = await runWithTenant(
      anon.id,
      () => dispatchMcpTool("aggregate_year", { year: 2026 }),
      {
        anonymous: true,
      },
    );
    expect(aggregate.isError ?? false).toBe(false);

    const chat = await runWithTenant(
      anon.id,
      () => dispatchMcpTool("run_agent_chat", { message: "hi" }),
      {
        anonymous: true,
      },
    );
    expect(chat.isError).toBe(true);

    // 画像のアップロード・添付は匿名でも使える
    const uploaded = await runWithTenant(
      anon.id,
      () =>
        dispatchMcpTool("upload_file", {
          content_base64: PNG_BASE64,
          content_type: "image/png",
        }),
      { anonymous: true },
    );
    expect(uploaded.isError ?? false).toBe(false);
    expect(uploaded.content[0]?.text).toContain("file_id");

    const asset = await runWithTenant(
      anon.id,
      () =>
        dispatchMcpTool("create_fixed_asset", {
          name: "テスト資産",
          acquisition_date: "2025-04-01",
          cost: 100_000,
          useful_life_years: 4,
        }),
      { anonymous: true },
    );
    expect(asset.isError ?? false).toBe(false);
    const assetParsed = JSON.parse(asset.content[0]?.text ?? "{}") as {
      id?: number;
      asset?: { id?: number };
    };
    const assetId = assetParsed.id ?? assetParsed.asset?.id;
    expect(assetId).toBeGreaterThan(0);
    const assetImage = await runWithTenant(
      anon.id,
      () =>
        dispatchMcpTool("upload_file", {
          content_base64: PNG_BASE64,
          content_type: "image/png",
          purpose: "fixed_asset",
        }),
      { anonymous: true },
    );
    expect(assetImage.isError ?? false).toBe(false);
    const attached = await runWithTenant(
      anon.id,
      () =>
        dispatchMcpTool("attach_fixed_asset_image", {
          id: assetId,
          file_id: (JSON.parse(assetImage.content[0]?.text ?? "{}") as { file_id: string }).file_id,
        }),
      { anonymous: true },
    );
    expect(attached.isError ?? false).toBe(false);

    // 画像の自動判定（AI）は匿名では拒否される
    const analyzed = await runWithTenant(
      anon.id,
      () =>
        dispatchMcpTool("analyze_receipt", {
          imageBase64: PNG_BASE64,
          mimeType: "image/png",
        }),
      { anonymous: true },
    );
    expect(analyzed.isError).toBe(true);
    expect(analyzed.content[0]?.text).toContain("自動判定");

    const added = await runWithTenant(
      anon.id,
      () =>
        dispatchMcpTool("create_transaction", {
          date: "2025-03-01",
          description: "売上",
          amount: 1_000_000,
          category: "売上高",
          income_type: "business",
        }),
      { anonymous: true },
    );
    expect(added.isError ?? false).toBe(false);

    const xtx = await runWithTenant(
      anon.id,
      () => dispatchMcpTool("export_ledger_xtx", { year: 2025, taxpayer: sampleTaxpayer }),
      { anonymous: true },
    );
    expect(xtx.isError ?? false).toBe(false);
    expect(xtx.content[0]?.text).toContain("xtx");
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

  test("SaaS で自分のキーを使うユーザーも画像アップロードは使える（自動判定のゲート対象外）", async () => {
    process.env.ETAX_AUTH_MODE = "required";
    process.env.STRIPE_SECRET_KEY = "sk_test_dummy";
    process.env.STRIPE_PRICE_ID = "price_dummy";
    const db = await createTestDb();
    const user = await createUser(db, "free-plan-byok-gate@example.com", "password-123");
    await saveAgentSettings(db, { apiKey: "sk-or-own-key" }, user.id);

    const capabilities = await runWithTenant(user.id, () => resolveCapabilities(db));
    expect(capabilities.imageUpload).toBe(true);
    expect(capabilities.agentChat).toBe(true);

    const uploaded = await runWithTenant(user.id, () =>
      dispatchMcpTool("upload_file", {
        content_base64: PNG_BASE64,
        content_type: "image/png",
      }),
    );
    expect(uploaded.isError ?? false).toBe(false);
    expect(uploaded.content[0]?.text).toContain("file_id");
  });
});

describe("セルフホスト", () => {
  test("セルフホスト構成では XTX 生成（API・MCP）と画像アップロードが使える", async () => {
    delete process.env.ETAX_AUTH_MODE;

    const etax = await req("/api/etax/export-xtx", { method: "POST", json: xtxRequest });
    expect(etax.status).toBe(200);
    expect(String(etax.body["xtx"])).toContain("<?xml");

    const db = await createTestDb();
    const user = await createUser(db, "free-plan-selfhost@example.com", "password-123");

    // 自分の環境で動かす構成では capabilities に制約がかからない（画像も可）
    const capabilities = await runWithTenant(user.id, () => resolveCapabilities(db));
    expect(capabilities.imageUpload).toBe(true);
    expect(capabilities.agentChat).toBe(true);

    const added = await runWithTenant(user.id, () =>
      dispatchMcpTool("create_transaction", {
        date: "2025-03-01",
        description: "売上",
        amount: 1_000_000,
        category: "売上高",
        income_type: "business",
      }),
    );
    expect(added.isError ?? false).toBe(false);

    const xtx = await runWithTenant(user.id, () =>
      dispatchMcpTool("export_ledger_xtx", { year: 2025, taxpayer: sampleTaxpayer }),
    );
    expect(xtx.isError ?? false).toBe(false);
    expect(xtx.content[0]?.text).toContain("xtx");
  });
});
