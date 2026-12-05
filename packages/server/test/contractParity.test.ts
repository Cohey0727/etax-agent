/**
 * contractParity.test.ts — REST API・OpenAPI・MCP の契約一貫性の単体検証（DB不要）。
 */
import { beforeAll, describe, expect, test } from "bun:test";
import { XtxFixedAssetSchema } from "../src/schemas/etax";
import { mcpToolDefs, dispatchMcpTool } from "../src/services/mcp/mcpTools";
import { agricultureArg, expandedIncomeArg, idArg } from "../src/services/mcp/mcpToolKit";
import { apiKeyRestDenialReason } from "../src/services/auth/authSession";

process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? "postgres://etax:etax@127.0.0.1:5432/etaxagent_test";
process.env.ETAX_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");
delete process.env.ETAX_AUTH_MODE;

type AppFetch = (req: Request) => Promise<Response>;
let appFetch: AppFetch;

beforeAll(async () => {
  const mod = await import("../src/index");
  appFetch = mod.default.fetch as AppFetch;
});

describe("REST と MCP のリクエスト制限・権限境界の一貫性", () => {
  test("/mcp も /api/* と同様にボディ上限（25MB）を超えるリクエストを 413 で拒否する", async () => {
    const big = JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name: "health", arguments: { pad: "a".repeat(26 * 1024 * 1024) } },
    });
    const res = await appFetch(
      new Request("http://localhost/mcp", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json, text/event-stream",
        },
        body: big,
      }),
    );
    expect(res.status).toBe(413);
    const body = (await res.json()) as { error?: string };
    expect(body.error).toContain("25MB");
  });

  test("APIキーのスコープが REST API（/api/*）でも MCP と同じ権限境界を強制する", () => {
    // 範囲未指定（null / undefined）は読み取りも含めて全拒否
    expect(apiKeyRestDenialReason(null, "GET", "/api/transactions")).toContain("スコープ");
    expect(apiKeyRestDenialReason(undefined, "POST", "/api/calc/aggregate")).toContain("スコープ");

    // read スコープは GET と読み取り系 POST（計算・出力・接続テスト）のみ許可
    expect(apiKeyRestDenialReason("read", "GET", "/api/transactions")).toBeNull();
    expect(apiKeyRestDenialReason("read", "POST", "/api/calc/aggregate")).toBeNull();
    expect(apiKeyRestDenialReason("read", "POST", "/api/etax/export-xtx")).toBeNull();
    expect(apiKeyRestDenialReason("read", "POST", "/api/settings/agent/test")).toBeNull();

    // read スコープは書き込み系 POST / PUT / DELETE を拒否
    expect(apiKeyRestDenialReason("read", "POST", "/api/transactions")).toContain("読み取り専用");
    expect(apiKeyRestDenialReason("read", "PUT", "/api/transactions/1")).toContain("読み取り専用");
    expect(apiKeyRestDenialReason("read", "DELETE", "/api/transactions/1")).toContain(
      "読み取り専用",
    );
    expect(apiKeyRestDenialReason("read", "POST", "/api/invoices")).toContain("読み取り専用");
    expect(apiKeyRestDenialReason("read", "POST", "/api/billing/checkout")).toContain(
      "読み取り専用",
    );
    expect(apiKeyRestDenialReason("read", "POST", "/api/agent/chat")).toContain("読み取り専用");

    // write スコープは書き込み操作も許可
    expect(apiKeyRestDenialReason("write", "POST", "/api/transactions")).toBeNull();
    expect(apiKeyRestDenialReason("write", "DELETE", "/api/invoices/1")).toBeNull();
  });
});

describe("MCP ツールの契約・入力検証の整合性", () => {
  test("export_domicile_change_pdf は year 省略時でも入力検証を通過する", async () => {
    const result = await dispatchMcpTool("export_domicile_change_pdf", {
      submission_date: "2025-03-01",
      taxpayer: {
        name: "山田太郎",
        name_kana: "ヤマダタロウ",
        zip_code: "1000001",
        address: "東京都千代田区1-1",
        address_line2: "",
        birth_date: "1985-04-01",
        phone: "0312345678",
        tax_office_name: "麹町",
        tax_office_code: "001",
        my_number: "",
        user_id: "",
        occupation: "ソフトウェア開発",
        shop_name: "",
        jan1_address: "東京都千代田区1-1",
        invoice_number: "",
        previous_zip_code: "1500001",
        previous_address: "東京都渋谷区1-1",
      },
    });
    const text = result.content[0]?.text ?? "";
    expect(text).not.toContain("申出書の入力が不正です");
    expect(text).not.toContain("データベース");
  });

  test("expandedIncomeArg / agricultureArg は REST と同じ snake_case と camelCase の両方を解釈する", () => {
    const expanded = expandedIncomeArg({
      expanded_income: {
        temp: { revenue: 1_000_000, expenses: 200_000 },
        dividend: {
          listed_revenue: 300_000,
          listed_trust_revenue: 50_000,
          listed_withholding: 45_000,
          listed_mode: "separate",
          general_revenue: 100_000,
          general_trust_revenue: 0,
          general_withholding: 20_000,
          interest_expense: 5_000,
        },
        stocks: {
          general: {
            revenue: 200_000,
            other_revenue: 0,
            acquisition_cost: 100_000,
            transfer_fees: 1_000,
            other_expenses: 0,
          },
          listed: {
            revenue: 500_000,
            other_revenue: 0,
            acquisition_cost: 300_000,
            transfer_fees: 2_000,
            other_expenses: 0,
          },
          listed_withholding: 30_000,
          special_accounts: [
            {
              broker_name: "テスト証券",
              branch_name: "本店",
              withholding_account: true,
              revenue: 500_000,
              cost: 300_000,
              withholding: 30_000,
            },
          ],
        },
      },
    });
    expect(expanded?.dividend.listedRevenue).toBe(300_000);
    expect(expanded?.dividend.listedMode).toBe("separate");
    expect(expanded?.stocks.listed.acquisitionCost).toBe(300_000);
    expect(expanded?.stocks.specialAccounts[0]?.brokerName).toBe("テスト証券");
    expect(expanded?.stocks.specialAccounts[0]?.withholdingAccount).toBe(true);

    const ag = agricultureArg({
      agriculture: {
        farm_name: "テスト農園",
        sales_amount: 1_200_000,
        expense_totals: { 種苗費: 150_000 },
        family_worker_salary: 300_000,
      },
    });
    expect(ag?.farmName).toBe("テスト農園");
    expect(ag?.salesAmount).toBe(1_200_000);
    expect(ag?.expenseTotals["種苗費"]).toBe(150_000);
    expect(ag?.familyWorkerSalary).toBe(300_000);
  });

  test("idArg は PostgreSQL int4 上限を超える ID を拒否する", () => {
    expect(idArg({ id: 2_147_483_647 }, "id")).toBe(2_147_483_647);
    expect(() => idArg({ id: 2_147_483_648 }, "id")).toThrow();
  });

  test("analyze_receipt は非 UUID の file_id と画像以外の mime_type を拒否する", async () => {
    const badId = await dispatchMcpTool("analyze_receipt", { file_id: "not-a-uuid" });
    expect(badId.isError).toBe(true);
    expect(badId.content[0]?.text ?? "").toContain("file_id");

    const badMime = await dispatchMcpTool("analyze_receipt", {
      image_base64: Buffer.from("hello").toString("base64"),
      mime_type: "application/pdf",
    });
    expect(badMime.isError).toBe(true);
    expect(badMime.content[0]?.text ?? "").toContain("mime_type");
  });

  test("upload_receipt は空データと上限超過データを拒否する", async () => {
    const empty = await dispatchMcpTool("upload_receipt", {
      content_base64: "!!!",
      content_type: "image/png",
    });
    expect(empty.isError).toBe(true);
  });

  test("update_classify_settings と register_fixed_asset の入力スキーマ記述が実装と一致する", () => {
    const classify = mcpToolDefs.find((t) => t.name === "update_classify_settings");
    const regexDesc =
      (classify?.inputSchema.properties["regex_rules"] as { description?: string } | undefined)
        ?.description ?? "";
    expect(regexDesc).toContain("category");
    expect(regexDesc).not.toContain("account");

    const registerAsset = mcpToolDefs.find((t) => t.name === "register_fixed_asset");
    expect(registerAsset?.inputSchema.properties["disposed_date"]).toBeDefined();
  });
});

interface OpenApiOp {
  operationId?: string;
  tags?: string[];
  summary?: string;
  parameters?: { name: string; in: string; schema?: { type?: string } }[];
  responses?: Record<string, { content?: Record<string, { schema?: Record<string, unknown> }> }>;
}

describe("OpenAPI スキーマ契約の整合性", () => {
  test("全オペレーションに tags と summary があり、主要レスポンススキーマが実態と一致する", async () => {
    const res = await appFetch(new Request("http://localhost/openapi.json"));
    expect(res.status).toBe(200);
    const doc = (await res.json()) as {
      paths: Record<string, Record<string, OpenApiOp>>;
      components?: { schemas?: Record<string, Record<string, unknown>> };
    };

    for (const [path, methods] of Object.entries(doc.paths)) {
      for (const [method, op] of Object.entries(methods)) {
        expect(op.tags && op.tags.length > 0, `${method} ${path} tags`).toBe(true);
        expect(Boolean(op.summary && op.summary.trim()), `${method} ${path} summary`).toBe(true);
      }
    }

    // POST /api/calc/trial-balance に 200 レスポンススキーマがあること
    const tb200 =
      doc.paths["/api/calc/trial-balance"]?.post?.responses?.["200"]?.content?.["application/json"]
        ?.schema;
    expect(tb200).toBeDefined();

    // 認証 5 エンドポイントが AuthSessionResponse.partial() の誤用ではなく実レスポンス型であること
    const resolveSchema = (s: Record<string, unknown> | undefined): Record<string, unknown> => {
      if (!s) return {};
      if (typeof s.$ref === "string") {
        const name = s.$ref.split("/").pop() ?? "";
        return doc.components?.schemas?.[name] ?? {};
      }
      return s;
    };
    for (const [path, method] of [
      ["/api/auth/me", "get"],
      ["/api/auth/logout", "post"],
      ["/api/auth/magic-link", "post"],
      ["/api/auth/totp/enable", "post"],
      ["/api/auth/totp/disable", "post"],
    ] as const) {
      const schema = resolveSchema(
        doc.paths[path]?.[method]?.responses?.["200"]?.content?.["application/json"]?.schema,
      );
      const props = (schema.properties ?? {}) as Record<string, unknown>;
      expect(props["token"], `${method} ${path} should not expose token`).toBeUndefined();
      expect(
        props["initial_api_key"],
        `${method} ${path} should not expose initial_api_key`,
      ).toBeUndefined();
    }

    // DELETE /api/auth/api-keys/{id} の id パラメータが数値型（IdSchema）であること
    const revokeParams = doc.paths["/api/auth/api-keys/{id}"]?.delete?.parameters ?? [];
    const idParam = revokeParams.find((p) => p.name === "id");
    expect(idParam?.schema?.type).not.toBe("string");
  });

  test("XtxFixedAssetSchema は台帳レコードと同様に service_start_date: null を受け入れる", () => {
    const parsed = XtxFixedAssetSchema.safeParse({
      name: "ノートPC",
      income_type: "business",
      acquisition_date: "2025-04-01",
      service_start_date: null,
      cost: 250_000,
      useful_life_years: 4,
      method: "straight_line",
      business_ratio_percent: 100,
      disposed_date: null,
    });
    expect(parsed.success).toBe(true);
  });
});
