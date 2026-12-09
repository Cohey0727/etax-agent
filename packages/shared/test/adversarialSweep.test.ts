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
  emptyDeductionInputs,
  emptyMiscIncome,
  emptySalaryIncome,
  emptyTaxCreditInputs,
  amendmentTaxIncreaseOf,
  blueDeduction,
  businessPortionAmount,
  computeComprehensiveIncomeTax,
  computeConsumptionReturn,
  computeFurusatoLimit,
  computeIncomeTax,
  computeIncomeTaxFiling,
  computeResidentTax,
  computeInvoiceTotals,
  computeSimplifiedConsumptionReturn,
  computeSpecial20ConsumptionReturn,
  consumptionTax,
  deemedRate,
  depreciationSchedule,
  exclFromIncl,
  foreignTaxCredit,
  housingLoanCredit,
  incomeTaxSettlementOf,
  inputTaxFromTaxInclusive,
  invoiceLineAmount,
  nationalTaxFromIncl,
  outputTaxFromTaxInclusive,
  separateTaxAmount,
  spouseDeduction,
  SimplifiedConsumptionInput,
} from "../src";

const simplifiedBase: SimplifiedConsumptionInput = {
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
      ...simplifiedBase,
      salesByCategory: { 7: { incl10: 110_000, incl8: 0 } },
    } as unknown as SimplifiedConsumptionInput;
    expect(() => computeSimplifiedConsumptionReturn(input)).toThrow(/事業区分が不正/);
  });

  test("非有限の金額は例外になる（NaN の売上を 0 として計算しない）", () => {
    expect(() =>
      computeSimplifiedConsumptionReturn({
        ...simplifiedBase,
        salesByCategory: { 5: { incl10: NaN, incl8: 0 } },
      }),
    ).toThrow(/有限数/);
    expect(() =>
      computeSimplifiedConsumptionReturn({
        ...simplifiedBase,
        salesByCategory: { 5: { incl10: 110_000, incl8: Infinity } },
      }),
    ).toThrow(/有限数/);
    expect(() =>
      computeSimplifiedConsumptionReturn({ ...simplifiedBase, interimNational: NaN }),
    ).toThrow(/有限数/);
    expect(() =>
      computeSimplifiedConsumptionReturn({ ...simplifiedBase, returnsIncl10: NaN }),
    ).toThrow(/有限数/);
  });

  test("全て 0 の入力は全て 0 の結果（NaN を含まない）", () => {
    const result = computeSimplifiedConsumptionReturn({
      ...simplifiedBase,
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
      ...simplifiedBase,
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
    expect(() => computeConsumptionReturn({ ...base, purchasesIncl8: Infinity })).toThrow(/有限数/);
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
      consumptionTax({
        taxableSalesIncl: 110_000,
        method: "simplified",
        businessKind: "bogus" as never,
      }),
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
    expect(() => computeInvoiceTotals([line({ unitPrice: Infinity })], "floor")).toThrow(/有限数/);
    expect(() => computeInvoiceTotals([line({ taxRatePercent: NaN })], "floor")).toThrow(/有限数/);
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
    salaryIncome: emptySalaryIncome,
    miscIncome: emptyMiscIncome,
    deductions: emptyDeductionInputs,
    taxCredits: emptyTaxCreditInputs,
  };

  test("未定義の年度は推測で補わず例外になる", () => {
    for (const year of [2022, 2028, NaN]) {
      expect(() => computeIncomeTaxFiling({ ...filingBase, year })).toThrow(/未定義/);
      expect(() =>
        computeComprehensiveIncomeTax({
          year,
          ordinaryIncome: 1_000_000,
          deductions: emptyDeductionInputs,
          taxCredits: emptyTaxCreditInputs,
        }),
      ).toThrow(/未定義/);
    }
  });

  test("速算表の段境（課税所得1,950,000円は5%、1,951,000円は10%−97,500円）", () => {
    // EMPTY の控除合計は 880,000 のため、合計所得 2,830,000 で課税所得が 1,950,000
    const at = computeComprehensiveIncomeTax({
      year: 2025,
      ordinaryIncome: 2_830_000,
      deductions: emptyDeductionInputs,
      taxCredits: emptyTaxCreditInputs,
    });
    expect(at.taxableIncome).toBe(1_950_000);
    expect(at.incomeTaxComprehensive).toBe(97_500);
    const over = computeComprehensiveIncomeTax({
      year: 2025,
      ordinaryIncome: 2_831_000,
      deductions: emptyDeductionInputs,
      taxCredits: emptyTaxCreditInputs,
    });
    expect(over.taxableIncome).toBe(1_951_000);
    expect(over.incomeTaxComprehensive).toBe(97_600);
  });

  test("所得が負でも税額は負にならない", () => {
    const result = computeComprehensiveIncomeTax({
      year: 2025,
      ordinaryIncome: -500_000,
      deductions: emptyDeductionInputs,
      taxCredits: emptyTaxCreditInputs,
    });
    expect(result.taxableIncome).toBe(0);
    expect(result.incomeTaxComprehensive).toBe(0);
  });

  test("非有限の金額は黙って0やInfinityにせず例外になる", () => {
    expect(() =>
      computeIncomeTax({
        year: 2025,
        totalIncome: Infinity,
        deductions: emptyDeductionInputs,
        taxCredits: emptyTaxCreditInputs,
      }),
    ).toThrow(/有限数/);
    expect(() =>
      computeIncomeTax({
        year: 2025,
        totalIncome: NaN,
        deductions: emptyDeductionInputs,
        taxCredits: emptyTaxCreditInputs,
      }),
    ).toThrow(/有限数/);
    expect(() =>
      computeComprehensiveIncomeTax({
        year: 2025,
        ordinaryIncome: Infinity,
        deductions: emptyDeductionInputs,
        taxCredits: emptyTaxCreditInputs,
      }),
    ).toThrow(/有限数/);
    const tax = computeIncomeTax({
      year: 2025,
      totalIncome: 5_000_000,
      deductions: emptyDeductionInputs,
      taxCredits: emptyTaxCreditInputs,
    });
    expect(() => incomeTaxSettlementOf(tax, NaN, 0)).toThrow(/有限数/);
    expect(() => incomeTaxSettlementOf(tax, 0, Infinity)).toThrow(/有限数/);
    expect(() => amendmentTaxIncreaseOf(NaN, 0)).toThrow(/有限数/);
  });

  test("未知の配偶者区分・範囲外の住宅借入金等特別控除率・未知の分離課税区分は例外になる", () => {
    expect(() => spouseDeduction("bogus" as never, 5_000_000)).toThrow(/配偶者区分/);
    expect(() => housingLoanCredit(10_000_000, 300_000, Infinity)).toThrow(/有限数/);
    expect(() => housingLoanCredit(10_000_000, 300_000, 1.5)).toThrow(/範囲外/);
    expect(() => separateTaxAmount(2025, "bogus" as never, 1_000_000)).toThrow(/分離課税区分/);
    expect(() => separateTaxAmount(2025, "stocks", Infinity)).toThrow(/有限数/);
  });

  test("外国税額控除は大額所得（中間積が2^53超）でも精度落ちしない", () => {
    // a = 40_000_001, foreign = 250_000_001 → 積 = 10_000_000_290_000_001 > 2^53
    const split = foreignTaxCredit(50_000_000, 250_000_001, 250_000_001, 40_000_001);
    expect(split.incomePart).toBe(40_000_001);
  });
});

describe("消費税の本則境界・浮動小数・負値防御", () => {
  test("taxcalc consumptionTax（本則）は課税売上高5億円超で割合95%以上でも比例配分する", () => {
    // 課税売上 660,000,000（税抜 600,000,000 > 5億）・非課税 10,000,000 → 割合 98.36%
    const result = consumptionTax({
      taxableSalesIncl: 660_000_000,
      nontaxableSalesIncl: 10_000_000,
      inputTax: 100_000,
      method: "standard",
    });
    expect(result.detail.taxable_sales_ratio_percent).toBe(98.36);
    expect(result.inputTax).toBe(98_360);
  });

  test("taxcalc consumptionTax（本則）の按分は浮動小数誤差で1円ずれない", () => {
    // 課税売上（税込）319,000 → 税抜 290,000、非課税 99,710,000 → 割合 0.29%
    // 100,000 × 0.29% = 290（float 演算では 289.9999… → 289 にずれる）
    const result = consumptionTax({
      taxableSalesIncl: 319_000,
      nontaxableSalesIncl: 99_710_000,
      inputTax: 100_000,
      method: "standard",
    });
    expect(result.detail.taxable_sales_ratio_percent).toBe(0.29);
    expect(result.inputTax).toBe(290);
  });

  test("computeConsumptionReturn は負の非課税・免税・中間納付でゼロ除算や割合100%超にならない", () => {
    const result = computeConsumptionReturn({
      salesIncl10: 660_000_000,
      salesIncl8: 0,
      nontaxableSales: -600_000_000,
      exemptSales: -100_000,
      purchasesIncl10: 110_000,
      purchasesIncl8: 0,
      interimNational: -50_000,
      interimLocal: -10_000,
    });
    expect(result.ratio).toBe(100);
    expect(result.payableNational).toBe(result.diffNational);
    expect(Number.isFinite(result.totalPayable)).toBe(true);
  });

  test("exclFromIncl / nationalTaxFromIncl は不正な税率・非有限数を例外にする", () => {
    expect(() => exclFromIncl(110_000, 5)).toThrow(/税率/);
    expect(() => nationalTaxFromIncl(110_000, 5)).toThrow(/税率/);
    expect(() => exclFromIncl(Infinity, 10)).toThrow(/有限数/);
    expect(() => nationalTaxFromIncl(NaN, 10)).toThrow(/有限数/);
  });
});

describe("青色申告特別控除・金額ヘルパー・請求書明細・減価償却の敵対的入力", () => {
  test("blueDeduction は非有限数や未知の申告区分で NaN にならず例外になる", () => {
    expect(() => blueDeduction(NaN, 1_000_000)).toThrow(/有限数/);
    expect(() => blueDeduction(1_000_000, Infinity)).toThrow(/有限数/);
    expect(() => blueDeduction(1_000_000, 1_000_000, { filingType: "bogus" as never })).toThrow(
      /申告の種類/,
    );
  });

  test("businessPortionAmount / outputTaxFromTaxInclusive / inputTaxFromTaxInclusive は非有限数を例外にする", () => {
    expect(() => businessPortionAmount(Infinity, 50)).toThrow(/有限数/);
    expect(() => businessPortionAmount(NaN, 50)).toThrow(/有限数/);
    expect(() => outputTaxFromTaxInclusive(Infinity)).toThrow(/有限数/);
    expect(() => inputTaxFromTaxInclusive(NaN)).toThrow(/有限数/);
  });

  test("invoiceLineAmount の非有限数と computeInvoiceTotals の負の税率は例外になる", () => {
    expect(() =>
      invoiceLineAmount({
        itemName: "作業",
        quantity: NaN,
        unit: "式",
        unitPrice: 100,
        taxRatePercent: 10,
        isReducedRate: false,
      }),
    ).toThrow(/有限数/);
    expect(() =>
      computeInvoiceTotals(
        [
          {
            itemName: "作業",
            quantity: 1,
            unit: "式",
            unitPrice: 100,
            taxRatePercent: -10,
            isReducedRate: false,
          },
        ],
        "floor",
      ),
    ).toThrow(/税率/);
  });

  test("depreciationSchedule は実在しない日付・未知方式・非整数targetYear/cost・逆転除却日を例外にする", () => {
    const base = {
      acquisitionDate: "2024-01-10",
      cost: 100_000,
      usefulLifeYears: 5,
      method: "straight_line" as const,
      businessRatioPercent: 100,
    };
    expect(() => depreciationSchedule({ ...base, acquisitionDate: "2024-02-30" }, 2025)).toThrow(
      /日付/,
    );
    expect(() => depreciationSchedule({ ...base, method: "bogus" as never }, 2025)).toThrow(
      /償却方法/,
    );
    expect(() =>
      depreciationSchedule({ ...base, cost: 10, usefulLifeYears: 100 }, Infinity),
    ).toThrow(/対象年/);
    expect(() => depreciationSchedule({ ...base, cost: 100_000.5 }, 2025)).toThrow(/取得価額/);
    expect(() =>
      depreciationSchedule(
        { ...base, acquisitionDate: "2024-06-01", disposalDate: "2024-03-31" },
        2025,
      ),
    ).toThrow(/除却日/);
  });
});

describe("住民税・ふるさと納税上限（computeResidentTax / computeFurusatoLimit）", () => {
  const residentBase = {
    totalIncome: 5_000_000,
    deductions: emptyDeductionInputs,
    taxCredits: emptyTaxCreditInputs,
    furusatoDonations: 0,
  };

  test("未定義の年度は推測で補わず例外になる", () => {
    for (const year of [2022, 2028, NaN]) {
      expect(() => computeResidentTax({ ...residentBase, year })).toThrow(/未定義/);
      expect(() =>
        computeFurusatoLimit({
          year,
          totalIncome: 5_000_000,
          deductions: emptyDeductionInputs,
          taxCredits: emptyTaxCreditInputs,
          furusatoDonated: 0,
        }),
      ).toThrow(/未定義/);
    }
  });

  test("非有限の金額は黙って0やInfinityにせず例外になる", () => {
    expect(() => computeResidentTax({ ...residentBase, year: 2025, totalIncome: Infinity })).toThrow(
      /有限数/,
    );
    expect(() =>
      computeResidentTax({ ...residentBase, year: 2025, furusatoDonations: NaN }),
    ).toThrow(/有限数/);
    expect(() =>
      computeFurusatoLimit({
        year: 2025,
        totalIncome: NaN,
        deductions: emptyDeductionInputs,
        taxCredits: emptyTaxCreditInputs,
        furusatoDonated: 0,
      }),
    ).toThrow(/有限数/);
    expect(() =>
      computeFurusatoLimit({
        year: 2025,
        totalIncome: 5_000_000,
        deductions: emptyDeductionInputs,
        taxCredits: emptyTaxCreditInputs,
        furusatoDonated: Infinity,
      }),
    ).toThrow(/有限数/);
  });

  test("未知の配偶者区分は例外になる", () => {
    expect(() =>
      computeResidentTax({
        ...residentBase,
        year: 2025,
        deductions: { ...emptyDeductionInputs, spouseCategory: "bogus" as never },
      }),
    ).toThrow(/配偶者区分/);
  });

  test("所得が負でも所得割は負にならず、上限は自己負担の範囲に収まる", () => {
    const resident = computeResidentTax({ ...residentBase, year: 2025, totalIncome: -500_000 });
    expect(resident.taxableIncome).toBe(0);
    expect(resident.incomeLevy).toBe(0);
    const limit = computeFurusatoLimit({
      year: 2025,
      totalIncome: -500_000,
      deductions: emptyDeductionInputs,
      taxCredits: emptyTaxCreditInputs,
      furusatoDonated: 0,
    });
    expect(limit.limit).toBe(2_000);
    expect(limit.breakdown.selfBurden).toBeLessThanOrEqual(2_000);
  });
});
