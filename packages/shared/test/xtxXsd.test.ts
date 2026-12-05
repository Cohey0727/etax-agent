/**
 * xtxXsd.test.ts — 拡張所得ありの XTX 構造チェック。
 *
 * 第三表・計算明細書を含む生成物の構造（分離区分と主要タグ）を担保する。
 * 公式 XSD による検証はサーバー側のテスト
 * （packages/server/test/xtxOfficialXsd.test.ts）が、生成時の常時検証と
 * 同じ入口で行う。公式 XSD の同梱資産については
 * packages/shared/assets/etax-xsd の README を参照。
 * 構造面の常時チェックは xtx.test.ts / xtxShohi.test.ts 側にもある。
 */
import { describe, expect, test } from "bun:test";
import {
  emptyDeductionInputs,
  emptyMiscIncome,
  emptyTaxCreditInputs,
  ExpandedIncomeInput,
  Transaction,
  XtxTaxpayer,
  buildXtxFiling,
  computeCorrectedFigures,
  computeExpandedIncomes,
  computeIncomeTax,
  expandedWithholdingTotal,
  resolveTaxCreditInputs,
} from "../src";

const sampleTaxpayer: XtxTaxpayer = {
  name: "テスト太郎",
  nameKana: "テストタロウ",
  zipCode: "7220062",
  address: "広島県尾道市向東町3567-1",
  addressLine2: "",
  birthDate: "1980-04-01",
  phone: "080-2500-7879",
  taxOfficeName: "尾道",
  taxOfficeCode: "08121",
  myNumber: "",
  userId: "1234567890123456",
  occupation: "システムエンジニア",
  shopName: "",
  jan1Address: "",
};

function incomeSample(year: number): string {
  const transactions: Transaction[] = [
    {
      date: `${year}-06-15`,
      year,
      description: "事業売上",
      amount: 12_000_000,
      account: "普通預金",
      category: "売上高",
      income_type: "business",
      tax_category: "",
    },
    {
      date: `${year}-06-15`,
      year,
      description: "家賃収入",
      amount: 1_764_000,
      account: "普通預金",
      category: "家賃収入",
      income_type: "real_estate",
      tax_category: "",
    },
  ];
  const figures = computeCorrectedFigures(transactions, year);
  const tax = computeIncomeTax({
    year,
    totalIncome: figures._detail.business_income + figures._detail.real_estate_income,
    deductions: emptyDeductionInputs,
    taxCredits: { ...emptyTaxCreditInputs },
  });
  return buildXtxFiling({
    year,
    amendment: true,
    submissionDate: "2026-11-20",
    taxpayer: sampleTaxpayer,
    figures,
    deductionInputs: emptyDeductionInputs,
    miscIncome: emptyMiscIncome,
    tax,
    categoryTotals: { business: {}, realEstate: { 家賃収入: 1_764_000 } },
    withholdingTax: 0,
    prepaidTax: 0,
    originalThirdPeriodTax: 1_000_000,
  });
}

/** 配当・一時・株式等譲渡あり（第三表＋KOC080 の XSD 検証用） */
function expandedSample(year: number): string {
  const transactions: Transaction[] = [
    {
      date: `${year}-06-15`,
      year,
      description: "事業売上",
      amount: 12_000_000,
      account: "普通預金",
      category: "売上高",
      income_type: "business",
      tax_category: "",
    },
  ];
  const figures = computeCorrectedFigures(transactions, year);
  const expandedIncome: ExpandedIncomeInput = {
    temp: { revenue: 1_500_000, expenses: 300_000 },
    dividend: {
      listedRevenue: 800_000,
      listedTrustRevenue: 0,
      listedWithholding: 122_520,
      listedMode: "separate",
      generalRevenue: 200_000,
      generalTrustRevenue: 0,
      generalWithholding: 40_840,
      interestExpense: 100_000,
    },
    stocks: {
      general: {
        revenue: 1_000_000,
        otherRevenue: 0,
        acquisitionCost: 600_000,
        transferFees: 0,
        otherExpenses: 0,
      },
      listed: {
        revenue: 500_000,
        otherRevenue: 0,
        acquisitionCost: 900_000,
        transferFees: 0,
        otherExpenses: 0,
      },
      listedWithholding: 0,
      specialAccounts: [
        {
          brokerName: "テスト証券",
          branchName: "本店",
          withholdingAccount: true,
          revenue: 2_000_000,
          cost: 1_900_000,
          withholding: 15_315,
        },
      ],
    },
  };
  const expanded = computeExpandedIncomes(expandedIncome);
  const tax = computeIncomeTax({
    year,
    totalIncome:
      figures._detail.business_income +
      figures._detail.real_estate_income +
      expanded.comprehensiveAddition,
    deductions: emptyDeductionInputs,
    taxCredits: resolveTaxCreditInputs({ ...emptyTaxCreditInputs }, expanded),
    separateTaxation: {
      stockIncome: expanded.separateStockIncome,
      dividendIncome: expanded.separateDividendIncome,
    },
  });
  return buildXtxFiling({
    year,
    amendment: false,
    submissionDate: "2026-03-10",
    taxpayer: sampleTaxpayer,
    figures,
    deductionInputs: emptyDeductionInputs,
    miscIncome: emptyMiscIncome,
    expandedIncome,
    tax,
    categoryTotals: { business: {}, realEstate: {} },
    withholdingTax: expandedWithholdingTotal(expanded),
    prepaidTax: 0,
    originalThirdPeriodTax: null,
  });
}

describe("拡張所得ありのXTX構造", () => {
  test("第三表と計算明細書が含まれ、分離区分と主要タグが出る", () => {
    const xml = expandedSample(2025);
    expect(xml).toContain("<KOA020-3");
    expect(xml).toContain("<KOC080 ");
    expect(xml).toContain("<ABA00250><kubun_CD>1</kubun_CD></ABA00250>");
    // 第一表: 配当（総合分）・一時
    expect(xml).toContain("<ABB00070>200000</ABB00070>");
    expect(xml).toContain("<ABB00360>180000</ABB00360>");
    expect(xml).toContain("<ABB00230>1500000</ABB00230>");
    expect(xml).toContain("<ABB00400>350000</ABB00400>");
    // 第三表: 課税株式等（ヲ）40万円・課税配当（ワ）42万円（損失通算後）
    expect(xml).toContain("<ABL00500>400000</ABL00500>");
    expect(xml).toContain("<ABL00505>420000</ABL00505>");
    // 計算明細書: 一般株式等の所得金額・特定口座の明細行
    expect(xml).toContain("<EHD00160>400000</EHD00160>");
    expect(xml).toContain("<EHQ00040>テスト証券</EHQ00040>");
    // 計算明細書1面の上場株式等は特定口座分を含む総額（二重計上しない）
    expect(xml).toContain("<EHD00210>2500000</EHD00210>");
    expect(xml).toContain("<EHD00250>2800000</EHD00250>");
  });

  test("拡張所得がなければ第三表も計算明細書も出ない", () => {
    const xml = incomeSample(2025);
    expect(xml).not.toContain("<KOA020-3");
    expect(xml).not.toContain("<KOC080 ");
    expect(xml).not.toContain("<ABA00250>");
  });
});
