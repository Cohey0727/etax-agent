/**
 * filingInputs.test.ts — 申告入力（DeductionState）の空の状態・保存値の復元・
 * 部分パッチ・確定スナップショット・基準期間の課税売上高の検証。
 */
import { describe, expect, test } from "bun:test";
import {
  applyBreakdownEntries,
  applyDeductionPatch,
  computeFilingFigures,
  deriveBasePeriodSalesThousands,
  freshDeductionState,
  parseDeductionState,
  flatReductionInputApplies,
  smallBusinessSpecialName,
  snapshotFiguresOf,
  specialRelativeInputApplies,
  youngDependentInputApplies,
} from "../src/filingInputs";
import { emptyDeductionInputs, emptyTaxCreditInputs } from "../src/deductions";
import { Transaction } from "../src/types";

const tx = (
  date: string,
  amount: number,
  category: string,
  extra: Partial<Transaction> = {},
): Transaction => ({
  date,
  year: Number(date.slice(0, 4)),
  description: category,
  amount,
  account: "事業口座",
  category,
  income_type: "business",
  tax_category: "",
  ...extra,
});

describe("freshDeductionState", () => {
  test("源泉徴収税額・予定納税額と消費税の手入力は空の値で始まる", () => {
    const state = freshDeductionState();
    expect(state.incomeTaxPayments).toEqual({ withholdingTax: 0, prepaidTax: 0 });
    expect(state.consumptionFiling).toEqual({
      filingKind: 1,
      basePeriodSalesThousands: null,
      interimNational: 0,
      interimLocal: 0,
      originalNational: 0,
      originalLocal: 0,
    });
  });

  test("呼ぶたびに別のオブジェクトを返す（空の定数を共有しない）", () => {
    const a = freshDeductionState();
    const b = freshDeductionState();
    a.incomeTaxPayments.withholdingTax = 1;
    a.consumptionFiling.interimNational = 1;
    a.deductions.dependents.general = 1;
    expect(b.incomeTaxPayments.withholdingTax).toBe(0);
    expect(b.consumptionFiling.interimNational).toBe(0);
    expect(b.deductions.dependents.general).toBe(0);
  });
});

describe("parseDeductionState", () => {
  test("新しい項目の無い保存値は空の値で補う", () => {
    const state = parseDeductionState({ filingType: "blue55" });
    expect(state.filingType).toBe("blue55");
    expect(state.incomeTaxPayments).toEqual({ withholdingTax: 0, prepaidTax: 0 });
    expect(state.consumptionFiling.filingKind).toBe(1);
    expect(state.consumptionFiling.basePeriodSalesThousands).toBeNull();
  });

  test("保存した源泉徴収税額・予定納税額と消費税の手入力を復元する", () => {
    const saved = {
      incomeTaxPayments: { withholdingTax: 300_000, prepaidTax: 50_000 },
      consumptionFiling: {
        filingKind: 3 as const,
        basePeriodSalesThousands: 12_345,
        interimNational: 100_000,
        interimLocal: 28_200,
        originalNational: 400_000,
        originalLocal: 112_800,
      },
    };
    const state = parseDeductionState(JSON.parse(JSON.stringify(saved)));
    expect(state.incomeTaxPayments).toEqual(saved.incomeTaxPayments);
    expect(state.consumptionFiling).toEqual(saved.consumptionFiling);
  });

  test("壊れた値は0・確定・帳簿から求める（null）に寄せ、端数は切り捨てる", () => {
    const broken = {
      incomeTaxPayments: { withholdingTax: "300000", prepaidTax: 1234.9 },
      consumptionFiling: {
        filingKind: 2,
        basePeriodSalesThousands: "abc",
        interimNational: Number.NaN,
        interimLocal: null,
        originalNational: 10.7,
      },
    } as unknown as Parameters<typeof parseDeductionState>[0];
    const state = parseDeductionState(broken);
    expect(state.incomeTaxPayments).toEqual({ withholdingTax: 0, prepaidTax: 1234 });
    expect(state.consumptionFiling).toEqual({
      filingKind: 1,
      basePeriodSalesThousands: null,
      interimNational: 0,
      interimLocal: 0,
      originalNational: 10,
      originalLocal: 0,
    });
  });

  test("既存の項目の検証（配偶者の区分・申告の種類・内訳）はそのまま", () => {
    const state = parseDeductionState({
      deductions: { ...emptyDeductionInputs, spouseCategory: "unknown" as never },
      filingType: "blue99" as never,
      donationEntries: [{ id: "", recipient: 1, amount: 1000.5 }, null] as never,
    });
    expect(state.deductions.spouseCategory).toBe("none");
    expect(state.filingType).toBe("blue65");
    expect(state.donationEntries).toEqual([
      { id: "breakdown-loaded-0", recipient: "", amount: 1000 },
    ]);
  });
});

describe("applyBreakdownEntries / applyDeductionPatch", () => {
  test("内訳の合計が対応する控除の金額へ入る", () => {
    const next = applyBreakdownEntries(freshDeductionState(), "medical", [
      { id: "a", recipient: "病院", amount: 120_000 },
      { id: "b", recipient: "薬局", amount: 30_000 },
    ]);
    expect(next.medicalEntries).toHaveLength(2);
    expect(next.deductions.medicalExpensesPaid).toBe(150_000);
  });

  test("部分パッチは指定した項目だけを変え、税額控除も受け付ける", () => {
    const base = freshDeductionState();
    const next = applyDeductionPatch(base, {
      deductions: { dependents: { ...base.deductions.dependents, general: 2 } },
      taxCredits: { housingLoanBalance: 30_000_000 },
      filingType: "white",
      entries: { donations: [{ id: "d", recipient: "市", amount: 50_000 }] },
    });
    expect(next.deductions.dependents.general).toBe(2);
    expect(next.taxCredits.housingLoanBalance).toBe(30_000_000);
    expect(next.taxCredits.housingLoanRate).toBe(emptyTaxCreditInputs.housingLoanRate);
    expect(next.filingType).toBe("white");
    expect(next.deductions.donationsTotal).toBe(50_000);
    expect(next.incomeTaxPayments).toEqual(base.incomeTaxPayments);
  });
});

describe("computeFilingFigures / snapshotFiguresOf", () => {
  // 不動産（事業的規模でない）だけを帳簿に持ち、農業所得と一時所得を申告入力で持つ。
  const transactions = [
    tx("2025-03-01", 2_000_000, "家賃収入", { income_type: "real_estate" }),
    tx("2025-03-10", -500_000, "修繕費", { income_type: "real_estate" }),
  ];
  const state = {
    ...freshDeductionState(),
    agriculture: {
      ...freshDeductionState().agriculture,
      salesAmount: 3_000_000,
      expenseTotals: { 肥料費: 1_000_000 },
    },
    expandedIncome: {
      ...freshDeductionState().expandedIncome,
      temp: { revenue: 1_500_000, expenses: 0 },
    },
  };

  test("合計所得に農業所得と一時所得（2分の1）を含め、青色申告特別控除は農業所得込みで配分する", () => {
    const f = computeFilingFigures(transactions, 2025, state);
    // 不動産 150万 + 農業 200万 − 青色 65万（不動産へ先に配分）+ 一時 (150万 − 50万) / 2
    expect(f.corrected.blue_deduction).toBe(650_000);
    expect(f.corrected._detail.real_estate_income).toBe(850_000);
    expect(f.corrected._detail.agriculture_income).toBe(2_000_000);
    expect(f.expanded.comprehensiveAddition).toBe(500_000);
    expect(f.totalIncome).toBe(3_350_000);
    expect(f.taxResult.totalIncome).toBe(3_350_000);
  });

  test("帳簿に取引が無い年（給与だけ）も確定スナップショットを作る", () => {
    const f = computeFilingFigures([], 2025, {
      ...freshDeductionState(),
      salaryIncome: { revenue: 5_000_000, adjustmentEligible: false },
    });
    const snapshot = snapshotFiguresOf(f);
    expect(snapshot.business_income).toBe(0);
    expect(snapshot.total_income).toBe(f.taxResult.totalIncome);
    expect(snapshot.final_tax).toBe(f.taxResult.finalTax);
  });

  test("確定スナップショットの所得内訳も同じ計算から作る", () => {
    const f = computeFilingFigures(transactions, 2025, state);
    expect(snapshotFiguresOf(f)).toEqual({
      business_income: 0,
      real_estate_income: 850_000,
      misc_income: 0,
      total_income: 3_350_000,
      total_deductions: f.taxResult.deductionsTotal,
      taxable_income: f.taxResult.taxableIncome,
      final_tax: f.taxResult.finalTax,
    });
  });
});

describe("computeFilingFigures の総所得金額（損益通算 → 一時所得の1/2）", () => {
  // 事業の赤字 100万（白色）と一時所得の金額 150万（収入 200万 − 特別控除 50万）
  const transactions = [
    tx("2025-03-01", 1_000_000, "売上高"),
    tx("2025-03-02", -2_000_000, "外注費"),
  ];
  const state = {
    ...freshDeductionState(),
    filingType: "white" as const,
    expandedIncome: {
      ...freshDeductionState().expandedIncome,
      temp: { revenue: 2_000_000, expenses: 0 },
    },
  };

  test("事業の赤字は一時所得と通算してから1/2にする", () => {
    const f = computeFilingFigures(transactions, 2025, state);
    // (150万 − 100万) × 1/2 = 25万（先に1/2にして 75万 − 100万 = −25万 とはしない）
    expect(f.totalIncome).toBe(250_000);
    expect(f.taxResult.totalIncome).toBe(250_000);
    expect(f.tempIncomeAddition).toBe(1_250_000);
  });

  test("経常所得が黒字なら一時所得の金額の1/2をそのまま加える", () => {
    const f = computeFilingFigures([tx("2025-03-01", 1_000_000, "売上高")], 2025, state);
    expect(f.totalIncome).toBe(1_750_000);
    expect(f.tempIncomeAddition).toBe(750_000);
  });
});

describe("deriveBasePeriodSalesThousands", () => {
  test("2年前の課税売上（税込）を税抜にして千円未満を切り捨てる", () => {
    const transactions = [
      tx("2023-05-01", 11_000_000, "売上高", { tax_category: "課税売上10%" }),
      tx("2023-06-01", 1_080_000, "売上高", { tax_category: "課税売上8%" }),
    ];
    expect(deriveBasePeriodSalesThousands(transactions, 2025)).toBe(11_000);
  });

  test("2年前の帳簿が無ければ 0", () => {
    expect(deriveBasePeriodSalesThousands([tx("2025-01-01", 1_100_000, "売上高")], 2025)).toBe(0);
  });
});

describe("年分によって出す入力欄・名前", () => {
  test("23歳未満の扶養親族の有無は、生命保険料控除の特例がある年分（令和8年分以後）だけ受ける", () => {
    expect(youngDependentInputApplies(2025)).toBe(false);
    expect(youngDependentInputApplies(2026)).toBe(true);
    expect(youngDependentInputApplies(2027)).toBe(true);
    expect(youngDependentInputApplies(2030)).toBe(false);
  });

  test("定額減税の入力は対象の年分（令和6年分）だけ受ける", () => {
    expect(flatReductionInputApplies(2023)).toBe(false);
    expect(flatReductionInputApplies(2024)).toBe(true);
    expect(flatReductionInputApplies(2025)).toBe(false);
    expect(flatReductionInputApplies(2030)).toBe(false);
  });

  test("小規模事業者の消費税の特例は年分の率で名前を付け、特例の無い年分は null", () => {
    expect(smallBusinessSpecialName(2025)).toBe("2割特例");
    expect(smallBusinessSpecialName(2027)).toBe("3割特例");
    expect(smallBusinessSpecialName(2030)).toBeNull();
  });
});

describe("specialRelativeInputApplies", () => {
  test("特定親族特別控除のある年分（令和7年分以後）だけ入力を受ける", () => {
    expect(specialRelativeInputApplies(2024)).toBe(false);
    expect(specialRelativeInputApplies(2025)).toBe(true);
    expect(specialRelativeInputApplies(2026)).toBe(true);
    expect(specialRelativeInputApplies(2027)).toBe(true);
  });

  test("税務パラメータの無い年分は受けない", () => {
    expect(specialRelativeInputApplies(1999)).toBe(false);
  });
});

describe("特定口座の明細の id", () => {
  test("保存値の id を保ち、id の無い明細はそのまま読む", () => {
    const base = freshDeductionState().expandedIncome;
    const state = parseDeductionState({
      expandedIncome: {
        ...base,
        stocks: {
          ...base.stocks,
          specialAccounts: [
            {
              id: "account-a",
              brokerName: "A証券",
              branchName: "",
              withholdingAccount: true,
              revenue: 1,
              cost: 0,
              withholding: 0,
            },
            {
              brokerName: "B証券",
              branchName: "",
              withholdingAccount: true,
              revenue: 2,
              cost: 0,
              withholding: 0,
            },
          ],
        },
      },
    });
    expect(state.expandedIncome.stocks.specialAccounts.map((a) => a.id)).toEqual([
      "account-a",
      undefined,
    ]);
    expect(state.expandedIncome.stocks.specialAccounts[1]?.brokerName).toBe("B証券");
  });
});
