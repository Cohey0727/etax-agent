/**
 * xtxOfficialXsd.test.ts — 生成 XTX の公式 XML スキーマ検証（常時実行）。
 *
 * 公式 XSD は packages/shared/assets/etax-xsd に同梱済み（e-Tax 仕様書
 * 「19 XMLスキーマ」令和8年9月版から、検証対象の手続が参照する 296
 * ファイルの閉包のみ。取得・更新手順は同フォルダの README 参照）。
 * 検証はサーバーの常時検証（services/etax/xsdValidator）と同じ入口で
 * 行い、生成サンプル全件が valid になることを担保する。
 *
 * 手続VR・名前空間・IT部の必須要素と並び順・zeimusho の表記を外すと
 * WEB版「作成済みデータの利用」で SE00S170 になるため、この検証で担保する。
 * 構造面のチェックは shared の xtx.test.ts / xtxShohi.test.ts 側にもある。
 */
import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import {
  emptyDeductionInputs,
  emptyMiscIncome,
  emptyTaxCreditInputs,
  ExpandedIncomeInput,
  Transaction,
  XtxTaxpayer,
  buildConsumptionXtx,
  buildSimplifiedConsumptionXtx,
  buildSpecial20ConsumptionXtx,
  buildXtxFiling,
  computeConsumptionReturn,
  computeCorrectedFigures,
  computeExpandedIncomes,
  computeIncomeTax,
  computeSimplifiedConsumptionReturn,
  computeSpecial20ConsumptionReturn,
  depreciationDetailRow,
  expandedWithholdingTotal,
  resolveTaxCreditInputs,
  salaryIncomeAmount,
} from "@etax/shared";
import { validateXtxWithOfficialXsd } from "../src/services/etax/xsdValidator";

delete process.env.ETAX_XSD_DIR;

const XSD_DIR = join(import.meta.dir, "../../shared/assets/etax-xsd");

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

/** 令和6年分・定額減税あり（ABB00682/684 の XSD 検証用） */
function flatReductionSample(): string {
  const year = 2024;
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
  const tax = computeIncomeTax({
    year,
    totalIncome: figures._detail.business_income + figures._detail.real_estate_income,
    deductions: emptyDeductionInputs,
    taxCredits: { ...emptyTaxCreditInputs, flatReduction: 30_000 },
  });
  return buildXtxFiling({
    year,
    amendment: false,
    submissionDate: "2025-03-10",
    taxpayer: sampleTaxpayer,
    figures,
    deductionInputs: emptyDeductionInputs,
    miscIncome: emptyMiscIncome,
    tax,
    categoryTotals: { business: {}, realEstate: {} },
    withholdingTax: 0,
    prepaidTax: 0,
    originalThirdPeriodTax: null,
  });
}

/** 令和7年分・特定親族特別控除あり（ABB00542 の XSD 検証用） */
function specialRelativeSample(): string {
  const year = 2025;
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
  const deductionInputs = {
    ...emptyDeductionInputs,
    specialRelativeTotalIncome: 1_000_000,
  };
  const tax = computeIncomeTax({
    year,
    totalIncome: figures._detail.business_income + figures._detail.real_estate_income,
    deductions: deductionInputs,
    taxCredits: { ...emptyTaxCreditInputs },
  });
  return buildXtxFiling({
    year,
    amendment: false,
    submissionDate: "2026-03-10",
    taxpayer: sampleTaxpayer,
    figures,
    deductionInputs,
    miscIncome: emptyMiscIncome,
    tax,
    categoryTotals: { business: {}, realEstate: {} },
    withholdingTax: 0,
    prepaidTax: 0,
    originalThirdPeriodTax: null,
  });
}

function salarySample(year: number): string {
  const transactions: Transaction[] = [
    {
      date: `${year}-06-15`,
      year,
      description: "事業売上",
      amount: 3_000_000,
      account: "普通預金",
      category: "売上高",
      income_type: "business",
      tax_category: "",
    },
  ];
  const figures = computeCorrectedFigures(transactions, year);
  const salaryRevenue = 5_000_000;
  const tax = computeIncomeTax({
    year,
    totalIncome:
      figures._detail.business_income +
      figures._detail.real_estate_income +
      salaryIncomeAmount(year, salaryRevenue),
    deductions: emptyDeductionInputs,
    taxCredits: { ...emptyTaxCreditInputs },
  });
  return buildXtxFiling({
    year,
    amendment: false,
    submissionDate: "2026-03-10",
    taxpayer: sampleTaxpayer,
    figures,
    deductionInputs: emptyDeductionInputs,
    miscIncome: emptyMiscIncome,
    salaryIncome: { revenue: salaryRevenue },
    tax,
    categoryTotals: { business: {}, realEstate: {} },
    withholdingTax: 500_000,
    prepaidTax: 0,
    originalThirdPeriodTax: null,
  });
}

function whiteSample(year: number): string {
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
      description: "仕入",
      amount: -1_000_000,
      account: "普通預金",
      category: "仕入高",
      income_type: "business",
      tax_category: "",
    },
    {
      date: `${year}-06-15`,
      year,
      description: "通信費",
      amount: -300_000,
      account: "普通預金",
      category: "通信費",
      income_type: "business",
      tax_category: "",
    },
    {
      date: `${year}-06-15`,
      year,
      description: "固定資産税",
      amount: -50_000,
      account: "普通預金",
      category: "租税公課",
      income_type: "business",
      tax_category: "",
    },
    {
      date: `${year}-06-15`,
      year,
      description: "会議費",
      amount: -20_000,
      account: "普通預金",
      category: "会議費",
      income_type: "business",
      tax_category: "",
    },
    {
      date: `${year}-06-15`,
      year,
      description: "雑費",
      amount: -10_000,
      account: "普通預金",
      category: "雑費",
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
    {
      date: `${year}-06-15`,
      year,
      description: "修繕費",
      amount: -100_000,
      account: "普通預金",
      category: "修繕費",
      income_type: "real_estate",
      tax_category: "",
    },
    {
      date: `${year}-06-15`,
      year,
      description: "管理費",
      amount: -60_000,
      account: "普通預金",
      category: "管理費",
      income_type: "real_estate",
      tax_category: "",
    },
  ];
  const figures = computeCorrectedFigures(transactions, year, { filingType: "white" });
  const tax = computeIncomeTax({
    year,
    totalIncome: figures._detail.business_income + figures._detail.real_estate_income,
    deductions: emptyDeductionInputs,
    taxCredits: { ...emptyTaxCreditInputs },
  });
  return buildXtxFiling({
    year,
    amendment: false,
    submissionDate: "2026-03-10",
    taxpayer: sampleTaxpayer,
    figures,
    filingType: "white",
    deductionInputs: emptyDeductionInputs,
    miscIncome: emptyMiscIncome,
    tax,
    categoryTotals: {
      business: {
        仕入高: 1_000_000,
        通信費: 300_000,
        租税公課: 50_000,
        会議費: 20_000,
        雑費: 10_000,
      },
      realEstate: { 家賃収入: 1_764_000, 修繕費: 100_000, 管理費: 60_000 },
    },
    withholdingTax: 0,
    prepaidTax: 0,
    originalThirdPeriodTax: null,
  });
}

function depBsSample(year: number): string {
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
  const depRow = depreciationDetailRow(
    "パソコン",
    {
      acquisitionDate: `${year}-04-01`,
      cost: 600_000,
      usefulLifeYears: 4,
      method: "straight_line",
      businessRatioPercent: 100,
    },
    year,
    "1台",
  );
  const incomeBeforeBlue = figures._detail.business_income_before_deduction;
  return buildXtxFiling({
    year,
    amendment: false,
    submissionDate: "2026-03-10",
    // 半角カナは e-Tax の文字列型で使えないため、生成時に全角へ寄せる
    taxpayer: {
      ...sampleTaxpayer,
      address: `${sampleTaxpayer.address} ｺｰﾎﾟ尾道101`,
      shopName: "ﾃｽﾄ商店",
    },
    figures,
    deductionInputs: emptyDeductionInputs,
    miscIncome: emptyMiscIncome,
    tax,
    categoryTotals: { business: {}, realEstate: { 家賃収入: 1_764_000 } },
    withholdingTax: 0,
    prepaidTax: 0,
    originalThirdPeriodTax: null,
    // 不動産所得用（KOA220）の減価償却明細は3ページ目に置く様式
    depreciation: { business: depRow ? [depRow] : [], realEstate: depRow ? [depRow] : [] },
    balanceSheet: {
      opening: { cash: 1_000_000, capital: 1_000_000 },
      closing: { cash: 1_000_000 + incomeBeforeBlue },
      ownerLoan: 0,
      ownerBorrowing: 0,
    },
  });
}

function shohiSample(): string {
  const input = {
    salesIncl10: 15_352_564,
    salesIncl8: 0,
    nontaxableSales: 0,
    exemptSales: 0,
    purchasesIncl10: 4_496_249,
    purchasesIncl8: 0,
    interimNational: 0,
    interimLocal: 0,
  };
  return buildConsumptionXtx({
    taxpayer: sampleTaxpayer,
    periodFrom: "2025-01-01",
    periodTo: "2025-12-31",
    submissionDate: "2026-11-15",
    filingKind: 1,
    basePeriodSalesThousands: 11_345,
    input,
    result: computeConsumptionReturn(input),
    originalNational: null,
    originalLocal: null,
  });
}

function shohi8Sample(): string {
  // 軽減税率8%の売上・仕入がある本則（AAQ/AAT の税率別内訳の順序を検証）
  const input = {
    salesIncl10: 15_352_564,
    salesIncl8: 5_400_000,
    nontaxableSales: 100_000,
    exemptSales: 0,
    purchasesIncl10: 4_496_249,
    purchasesIncl8: 1_080_000,
    interimNational: 0,
    interimLocal: 0,
  };
  return buildConsumptionXtx({
    taxpayer: sampleTaxpayer,
    periodFrom: "2025-01-01",
    periodTo: "2025-12-31",
    submissionDate: "2026-11-15",
    filingKind: 1,
    basePeriodSalesThousands: 11_345,
    input,
    result: computeConsumptionReturn(input),
    originalNational: null,
    originalLocal: null,
  });
}

/** 本則・還付の修正申告（AAK00130 に負の値、既確定税額に還付の△を出す） */
function shohiRefundAmendSample(): string {
  const input = {
    salesIncl10: 1_100_000,
    salesIncl8: 0,
    nontaxableSales: 0,
    exemptSales: 0,
    purchasesIncl10: 3_300_000,
    purchasesIncl8: 0,
    interimNational: 0,
    interimLocal: 0,
  };
  return buildConsumptionXtx({
    taxpayer: sampleTaxpayer,
    periodFrom: "2025-01-01",
    periodTo: "2025-12-31",
    submissionDate: "2026-06-10",
    filingKind: 3,
    basePeriodSalesThousands: 0,
    input,
    result: computeConsumptionReturn(input),
    originalNational: -312_000,
    originalLocal: -88_000,
  });
}

function kanniSample(): string {
  const input = {
    salesByCategory: { 5: { incl10: 16_885_000, incl8: 0 } },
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
  return buildSimplifiedConsumptionXtx({
    taxpayer: sampleTaxpayer,
    periodFrom: "2027-01-01",
    periodTo: "2027-12-31",
    submissionDate: "2028-02-15",
    filingKind: 1,
    basePeriodSales: 12_378_000,
    input,
    result: computeSimplifiedConsumptionReturn(input),
    originalNational: null,
    originalLocal: null,
  });
}

function special20Sample(): string {
  // 返還等・貸倒回収・貸倒れあり（AAJ00030/60/70・AAU・AAV の出力と順序を検証）
  const input = {
    salesIncl10: 11_000_000,
    salesIncl8: 1_080_000,
    nontaxableSales: 0,
    exemptSales: 0,
    returnsIncl10: 110_000,
    returnsIncl8: 0,
    badDebtRecoveryTax10: 7_800,
    badDebtRecoveryTax8: 0,
    badDebtTax10: 3_900,
    badDebtTax8: 0,
    interimNational: 0,
    interimLocal: 0,
  };
  return buildSpecial20ConsumptionXtx({
    taxpayer: sampleTaxpayer,
    periodFrom: "2025-01-01",
    periodTo: "2025-12-31",
    submissionDate: "2026-11-15",
    filingKind: 1,
    basePeriodSalesThousands: 0,
    input,
    result: computeSpecial20ConsumptionReturn(input),
    originalNational: null,
    originalLocal: null,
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

describe("公式XMLスキーマ検証", () => {
  test("所得税 2023〜2026 と消費税の生成物が公式XSDを通る", async () => {
    const samples: [string, string][] = [
      ["shotoku2023", incomeSample(2023)],
      ["shotoku2024", incomeSample(2024)],
      ["shotokuFlat2024", flatReductionSample()],
      ["shotoku2025", incomeSample(2025)],
      ["shotokuSpecial2025", specialRelativeSample()],
      ["shotokuWhite2025", whiteSample(2025)],
      ["shotokuSalary2025", salarySample(2025)],
      ["shotokuDepBs2025", depBsSample(2025)],
      ["shotokuExpanded2023", expandedSample(2023)],
      ["shotokuExpanded2024", expandedSample(2024)],
      ["shotokuExpanded2025", expandedSample(2025)],
      ["shohi2025", shohiSample()],
      ["shohi8", shohi8Sample()],
      ["shohiRefundAmend", shohiRefundAmendSample()],
      ["shohiSpecial20", special20Sample()],
      ["shohiKanni2027", kanniSample()],
    ];
    // 2026年分の所得税XSD（RKO0010-260.xsd）は令和8年9月版の仕様書セット
    // には未収録（令和9年1月受付開始分で公開予定）。ファイルがある場合のみ
    // 検証対象に加える。
    if (existsSync(join(XSD_DIR, "shotoku/RKO0010-260.xsd"))) {
      samples.push(["shotoku2026", incomeSample(2026)]);
    }
    for (const [name, xml] of samples) {
      const result = await validateXtxWithOfficialXsd(xml);
      expect(result, name).toEqual({ kind: "valid" });
    }
  }, 30_000);
});
