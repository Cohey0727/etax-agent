/**
 * furusatoLimitApi.test.ts — ふるさと納税の控除上限額の REST・MCP 結合テスト。
 *
 * 担保すること:
 * - POST /api/calc/furusato-limit が shared の計算と同じ上限額を返す
 *   （検証済みのケース: 合計所得 600万円・社会保険料 80万円 → 上限 138,575円）
 * - 生成 MCP ツール calculate_furusato_limit が REST と同じ結果を返す
 * - 手書き MCP ツール furusato_limit が帳簿DBの集計をもとに同じ上限額を返す
 * - 未定義の年分は 400 で理由を返す
 */
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { emptyDeductionInputs, emptyTaxCreditInputs } from "@etax/shared";
import { createTestDb } from "./testDb";
import { runWithTenant } from "../src/lib/tenantContext";
import { createUser } from "../src/repositories/userRepository";
import { McpToolResult } from "../src/services/mcp/mcpToolKit";
import { dispatchMcpTool } from "../src/services/mcp/mcpTools";
import "../src/app";

process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? "postgres://etax:etax@127.0.0.1:5432/etaxagent_test";
process.env.TEST_DATABASE_URL ??= "postgres://etax:etax@127.0.0.1:5432/etaxagent_test";
delete process.env.ETAX_AUTH_MODE;
delete process.env.ETAX_XSD_DIR;

type AppFetch = (req: Request) => Promise<Response>;
let appFetch: AppFetch;
let userId: number;

beforeAll(async () => {
  const mod = await import("../src/index");
  appFetch = mod.default.fetch as AppFetch;
});

beforeEach(async () => {
  const db = await createTestDb();
  userId = (await createUser(db, "furusato-limit@example.com", "password-123")).id;
});

async function requestJson(
  path: string,
  json: unknown,
): Promise<{ status: number; body: Record<string, unknown> }> {
  const res = await appFetch(
    new Request(`http://localhost${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(json),
    }),
  );
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}

function call(name: string, args: Record<string, unknown>): Promise<McpToolResult> {
  return runWithTenant(userId, () => dispatchMcpTool(name, args));
}

function json(result: McpToolResult): Record<string, unknown> {
  return JSON.parse(result.content[0]?.text ?? "") as Record<string, unknown>;
}

/** 合計所得 600万円・社会保険料 80万円（令和7年分）。上限は 138,575円で検証済み。 */
const caseA = {
  year: 2025,
  totalIncome: 6_000_000,
  deductions: { ...emptyDeductionInputs, socialInsurancePaid: 800_000 },
  taxCredits: { ...emptyTaxCreditInputs },
};

describe("POST /api/calc/furusato-limit", () => {
  test("上限額と内訳を返す", async () => {
    const r = await requestJson("/api/calc/furusato-limit", caseA);
    expect(r.status).toBe(200);
    expect(r.body.limit).toBe(138_575);
    expect(r.body.self_burden).toBe(2_000);
    expect(r.body.remaining).toBe(138_575);
    expect(r.body.income_tax_saving).toBe(27_975);
    expect(r.body.resident_basic_credit).toBe(13_657);
    expect(r.body.resident_special_credit).toBe(94_900);
    const resident = r.body.resident_tax as Record<string, unknown>;
    expect(resident.taxable_income).toBe(4_770_000);
    expect(resident.income_levy_before_credits).toBe(477_000);
    expect(resident.adjustment_credit).toBe(2_500);
  });

  test("寄附済み額を渡すと残り枠だけが減る", async () => {
    const r = await requestJson("/api/calc/furusato-limit", {
      ...caseA,
      deductions: { ...caseA.deductions, donationsTotal: 100_000 },
      furusato_donated: 100_000,
    });
    expect(r.status).toBe(200);
    expect(r.body.limit).toBe(138_575);
    expect(r.body.furusato_donated).toBe(100_000);
    expect(r.body.remaining).toBe(38_575);
  });

  test("未定義の年分は 400 で理由を返す", async () => {
    const r = await requestJson("/api/calc/furusato-limit", { ...caseA, year: 2022 });
    expect(r.status).toBe(400);
    expect(JSON.stringify(r.body)).toContain("対応年分");
  });
});

describe("MCP ツール", () => {
  test("生成ツール calculate_furusato_limit は REST と同じ結果を返す", async () => {
    const result = json(await call("calculate_furusato_limit", caseA));
    expect(result.limit).toBe(138_575);
    expect(result.self_burden).toBe(2_000);
    expect(result.remaining).toBe(138_575);
  });

  test("手書きツール furusato_limit は帳簿DBの集計から同じ上限を返す", async () => {
    // 事業所得 600万円（売上 665万円 − 青色申告特別控除 65万円）
    await call("create_transaction", {
      date: "2025-03-01",
      description: "売上",
      amount: 6_650_000,
      category: "売上高",
      income_type: "business",
    });
    const incomeTax = json(
      await call("income_tax", { year: 2025, deductions: { socialInsurancePaid: 800_000 } }),
    );
    expect(incomeTax.totalIncome).toBe(6_000_000);
    const result = json(
      await call("furusato_limit", { year: 2025, deductions: { socialInsurancePaid: 800_000 } }),
    );
    expect(result.limit).toBe(138_575);
    expect(result.self_burden).toBe(2_000);
    expect(result.remaining).toBe(138_575);
  });
});
