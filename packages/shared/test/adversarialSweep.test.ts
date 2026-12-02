/**
 * adversarialSweep.test.ts — 計算エントリごとの敵対的入力 sweep。
 *
 * 境界値・不正な金額・未定義の年度・不正な区分を与え、黙って誤った
 * 結果（NaN の混入、売上の消失など）を返さず、説明可能なエラーに
 * なることを検証する。あわせて、法令上の境界（課税売上割合95%・
 * 課税売上高5億円、所得税の速算表の段境、端数処理）での正しい
 * 振る舞いを固定する。
 */
import { describe, expect, test } from "bun:test";
import {
  EMPTY_DEDUCTION_INPUTS,
  EMPTY_MISC_INCOME,
  EMPTY_SALARY_INCOME,
  EMPTY_TAX_CREDIT_INPUTS,
  computeComprehensiveIncomeTax,
  computeConsumptionReturn,
  computeIncomeTaxFiling,
  computeInvoiceTotals,
  computeSimplifiedConsumptionReturn,
  computeSpecial20ConsumptionReturn,
  consumptionTax,
  deemedRate,
  type SimplifiedConsumptionInput,
} from "../src";

const SIMPLIFIED_BASE: SimplifiedConsumptionInput = {
  salesByCategory: { 5: { incl10: 110_000, incl8: 0 } },
  nontaxableSales: 0,
  exemptSales: 0,
  returnsIncl10: 0,
  returnsIncl8: 0,
  badDebtRecoveryTax10: 0,
  badDebtRecoveryTax8: 0,
  badDebtTax10: 0,
  badDebtTax8: 0,
  interimNational: 0,
  interimLocal: 0,
};

describe("簡易課税（computeSimplifiedConsumptionReturn / deemedRate）", () => {
  test("みなし仕入率は区分ごとに法定の率（消令57条）", () => {
    expect(deemedRate(1)).toBe(0.9);
    expect(deemedRate(2)).toBe(0.8);
    expect(deemedRate(3)).toBe(0.7);
    expect(deemedRate(4)).toBe(0.6);
    expect(deemedRate(5)).toBe(0.5);
    expect(deemedRate(6)).toBe(0.4);
  });

  test("不正な事業区分は NaN にならず例外になる", () => {
    for (const bad of [0, 7, -1, 1.5, NaN]) {
      expect(() => deemedRate(bad as never)).toThrow(/事業区分が不正/);
    }
  });

  test("定義外の事業区分の売上は黙って落とさず例外になる", () => {
    const input = {
      ...SIMPLIFIED_BASE,
      salesByCategory: { 7: { incl10: 110_000, incl8: 0 } },
    } as unknown as SimplifiedConsumptionInput;
    expect(() => computeSimplifiedConsumptionReturn(input)).toThrow(/事業区分が不正/);
  });

  test("非有限の金額は例外になる（NaN の売上を 0 として計算しない）", () => {
    expect(() =>
      computeSimplifiedConsumptionReturn({
        ...SIMPLIFIED_BASE,
        salesByCategory: { 5: { incl10: NaN, incl8: 0 } },
      }),
    ).toThrow(/有限数/);
    expect(() =>
      computeSimplifiedConsumptionReturn({
        ...SIMPLIFIED_BASE,
        salesByCategory: { 5: { incl10: 110_000, incl8: Infinity } },
      }),
    ).toThrow(/有限数/);
    expect(() =>
      computeSimplifiedConsumptionReturn({ ...SIMPLIFIED_BASE, interimNational: NaN }),
    ).toThrow(/有限数/);
    expect(() =>
      computeSimplifiedConsumptionReturn({ ...SIMPLIFIED_BASE, returnsIncl10: NaN }),
    ).toThrow(/有限数/);
  });

  test("全て 0 の入力は全て 0 の結果（NaN を含まない）", () => {
    const result = computeSimplifiedConsumptionReturn({
      ...SIMPLIFIED_BASE,
      salesByCategory: {},
    });
    expect(result.salesExcl).toBe(0);
    expect(result.totalPayable).toBe(0);
    for (const value of Object.values(result)) {
      if (typeof value === "number") expect(Number.isFinite(value)).toBe(true);
    }
  });

  test("負の売上は税込→税抜の変換で 0 に丸める（既存の変換規則）", () => {
    const result = computeSimplifiedConsumptionReturn({
      ...SIMPLIFIED_BASE,
      salesByCategory: { 5: { incl10: -110_000, incl8: 0 } },
    });
    expect(result.salesExcl).toBe(0);
    expect(result.categories).toEqual([]);
  });
});

describe("本則課税（computeConsumptionReturn）", () => {
  const base = {
    salesIncl10: 110_000,
    salesIncl8: 0,
    nontaxableSales: 0,
    exemptSales: 0,
    purchasesIncl10: 55_000,
    purchasesIncl8: 0,
    interimNational: 0,
    interimLocal: 0,
  };

  test("非有限の金額は例外になる", () => {
    expect(() => computeConsumptionReturn({ ...base, salesIncl10: NaN })).toThrow(/有限数/);
    expect(() => computeConsumptionReturn({ ...base, purchasesIncl8: Infinity })).toThrow(
      /有限数/,
    );
    expect(() => computeConsumptionReturn({ ...base, interimLocal: NaN })).toThrow(/有限数/);
  });

  test("課税売上割合ちょうど95%で全額控除、95%未満は一括比例配分", () => {
    // 課税売上（税抜）100,000。非課税 5,263 → 割合 95.00%（全額控除）
    const at95 = computeConsumptionReturn({ ...base, nontaxableSales: 5_263 });
    expect(at95.ratio).toBe(95);
    expect(at95.fullDeduction).toBe(true);
    // 非課税 5,264 → 割合 94.99%（比例配分）
    const below95 = computeConsumptionReturn({ ...base, nontaxableSales: 5_264 });
    expect(below95.ratio).toBe(94.99);
    expect(below95.fullDeduction).toBe(false);
  });

  test("課税売上高5億円超は割合100%でも全額控除にならない", () => {
    // 税込 550,000,110 → 税抜 500,000,100（5億円超）
    const over = computeConsumptionReturn({ ...base, salesIncl10: 550_000_110 });
    expect(over.ratio).toBe(100);
    expect(over.fullDeduction).toBe(false);
    // 税込 550,000,000 → 税抜 500,000,000（ちょうど5億円は要件内）
    const at = computeConsumptionReturn({ ...base, salesIncl10: 550_000_000 });
    expect(at.fullDeduction).toBe(true);
  });
});

describe("2割特例（computeSpecial20ConsumptionReturn）", () => {
  const base = {
    salesIncl10: 110_000,
    salesIncl8: 0,
    nontaxableSales: 0,
    exemptSales: 0,
    returnsIncl10: 0,
    returnsIncl8: 0,
    badDebtRecoveryTax10: 0,
    badDebtRecoveryTax8: 0,
    badDebtTax10: 0,
    badDebtTax8: 0,
    interimNational: 0,
    interimLocal: 0,
  };

  test("非有限の金額は例外になる", () => {
    expect(() => computeSpecial20ConsumptionReturn({ ...base, salesIncl10: NaN })).toThrow(
      /有限数/,
    );
    expect(() => computeSpecial20ConsumptionReturn({ ...base, badDebtTax10: NaN })).toThrow(
      /有限数/,
    );
  });

  test("控除は基礎税額の80%（2割特例）", () => {
    const result = computeSpecial20ConsumptionReturn(base);
    // 売上税額 7,800 の 80% が控除、納付は 20% 相当
    expect(result.specialCredit).toBe(6_240);
  });
});

describe("消費税の概算（taxcalc consumptionTax）", () => {
  test("未知の計算方式・事業区分は例外になる", () => {
    expect(() => consumptionTax({ taxableSalesIncl: 110_000, method: "bogus" as never })).toThrow(
      /未知の計算方式/,
    );
    expect(() =>
      consumptionTax({ taxableSalesIncl: 110_000, method: "simplified", businessKind: "bogus" as never }),
    ).toThrow(/未知の事業区分/);
  });

  test("非有限の金額は例外になる", () => {
    expect(() => consumptionTax({ taxableSalesIncl: NaN })).toThrow(/有限数/);
    expect(() => consumptionTax({ taxableSalesIncl: 110_000, inputTax: Infinity })).toThrow(
      /有限数/,
    );
  });

  test("特例の率は 0〜1 の範囲外を例外にし、境界は計算できる", () => {
    expect(() =>
      consumptionTax({ taxableSalesIncl: 110_000, method: "special20", specialRate: 1.5 }),
    ).toThrow(/範囲外/);
    expect(() =>
      consumptionTax({ taxableSalesIncl: 110_000, method: "special20", specialRate: -0.1 }),
    ).toThrow(/範囲外/);
    // 率 0 → 控除 100% で納付 0、率 1 → 控除 0 で全額納付
    expect(
      consumptionTax({ taxableSalesIncl: 110_000, method: "special20", specialRate: 0 })
        .nationalPayable,
    ).toBe(0);
    const full = consumptionTax({
      taxableSalesIncl: 110_000,
      method: "special20",
      specialRate: 1,
    });
    expect(full.inputTax).toBe(0);
    expect(full.nationalPayable).toBe(7_800);
  });

  test("課税標準額の千円境界（税込1,099円は税額0、1,100円は78円）", () => {
    expect(consumptionTax({ taxableSalesIncl: 1_099 }).outputTax).toBe(0);
    expect(consumptionTax({ taxableSalesIncl: 1_100 }).outputTax).toBe(78);
  });
});

describe("請求書（computeInvoiceTotals）", () => {
  const line = (patch: Partial<Parameters<typeof computeInvoiceTotals>[0][number]>) => ({
    itemName: "作業",
    quantity: 1,
    unit: "式",
    unitPrice: 100,
    taxRatePercent: 10,
    isReducedRate: false,
    ...patch,
  });

  test("非有限の数量・単価・税率は例外になる", () => {
    expect(() => computeInvoiceTotals([line({ quantity: NaN })], "floor")).toThrow(/有限数/);
    expect(() => computeInvoiceTotals([line({ unitPrice: Infinity })], "floor")).toThrow(
      /有限数/,
    );
    expect(() => computeInvoiceTotals([line({ taxRatePercent: NaN })], "floor")).toThrow(
      /有限数/,
    );
  });

  test("未知の端数処理は税額が NaN にならず例外になる", () => {
    expect(() => computeInvoiceTotals([line({})], "bogus" as never)).toThrow(/未知の端数処理/);
  });

  test("端数処理の境界（税率10%・税抜105円 → 切捨て10 / 四捨五入11 / 切上げ11）", () => {
    const lines = [line({ unitPrice: 105 })];
    expect(computeInvoiceTotals(lines, "floor").taxTotal).toBe(10);
    expect(computeInvoiceTotals(lines, "round").taxTotal).toBe(11);
    expect(computeInvoiceTotals(lines, "ceil").taxTotal).toBe(11);
    const lines104 = [line({ unitPrice: 104 })];
    expect(computeInvoiceTotals(lines104, "round").taxTotal).toBe(10);
    expect(computeInvoiceTotals(lines104, "ceil").taxTotal).toBe(11);
  });

  test("明細ゼロ件は全て 0", () => {
    const totals = computeInvoiceTotals([], "floor");
    expect(totals).toEqual({ groups: [], subtotal: 0, taxTotal: 0, total: 0 });
  });
});

describe("所得税（computeIncomeTaxFiling / computeComprehensiveIncomeTax）", () => {
  const filingBase = {
    transactions: [],
    salaryIncome: EMPTY_SALARY_INCOME,
    miscIncome: EMPTY_MISC_INCOME,
    deductions: EMPTY_DEDUCTION_INPUTS,
    taxCredits: EMPTY_TAX_CREDIT_INPUTS,
  };

  test("未定義の年度は推測で補わず例外になる", () => {
    for (const year of [2022, 2028, NaN]) {
      expect(() => computeIncomeTaxFiling({ ...filingBase, year })).toThrow(/未定義/);
      expect(() =>
        computeComprehensiveIncomeTax({
          year,
          ordinaryIncome: 1_000_000,
          deductions: EMPTY_DEDUCTION_INPUTS,
          taxCredits: EMPTY_TAX_CREDIT_INPUTS,
        }),
      ).toThrow(/未定義/);
    }
  });

  test("速算表の段境（課税所得1,950,000円は5%、1,951,000円は10%−97,500円）", () => {
    // EMPTY の控除合計は 880,000 のため、合計所得 2,830,000 で課税所得が 1,950,000
    const at = computeComprehensiveIncomeTax({
      year: 2025,
      ordinaryIncome: 2_830_000,
      deductions: EMPTY_DEDUCTION_INPUTS,
      taxCredits: EMPTY_TAX_CREDIT_INPUTS,
    });
    expect(at.taxableIncome).toBe(1_950_000);
    expect(at.incomeTaxComprehensive).toBe(97_500);
    const over = computeComprehensiveIncomeTax({
      year: 2025,
      ordinaryIncome: 2_831_000,
      deductions: EMPTY_DEDUCTION_INPUTS,
      taxCredits: EMPTY_TAX_CREDIT_INPUTS,
    });
    expect(over.taxableIncome).toBe(1_951_000);
    expect(over.incomeTaxComprehensive).toBe(97_600);
  });

  test("所得が負でも税額は負にならない", () => {
    const result = computeComprehensiveIncomeTax({
      year: 2025,
      ordinaryIncome: -500_000,
      deductions: EMPTY_DEDUCTION_INPUTS,
      taxCredits: EMPTY_TAX_CREDIT_INPUTS,
    });
    expect(result.taxableIncome).toBe(0);
    expect(result.incomeTaxComprehensive).toBe(0);
  });
});
