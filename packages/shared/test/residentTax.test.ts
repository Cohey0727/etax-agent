/**
 * residentTax.test.ts — 個人住民税の所得割額の検証（bun test）。
 * 検証する主な税務ルール（地方税法・自治体の計算表準拠）:
 *   (a) 所得控除は住民税の額（基礎控除 43万円・配偶者控除 33万円・扶養控除 33万円など）
 *   (b) 生命保険料控除・地震保険料控除は住民税の算式（新契約の区分上限 28,000円など）
 *   (c) 調整控除: 合計課税所得金額 200万円以下は min(人的控除差額, 課税所得) × 5%、
 *       200万円超は差額から超過分を引いて 5%（下限 2,500円）。基礎控除の差額は一律 5万円
 *   (d) 寄附金税額控除: 基本分（寄附金合計 − 2,000円）× 10%、特例分は
 *       （ふるさと納税額 − 2,000円）×（90% − 所得税率 × 1.021）で、
 *       調整控除後の所得割額の 20% が上限
 *   (e) 住宅借入金等特別控除は所得税で控除しきれない分が住民税へ移転する
 *   (f) 申告分離課税の所得割は 5%、特例分の上限の基礎になる所得割には含まれる
 */
import { describe, expect, test } from "bun:test";
import {
  computeIncomeTax,
  computeResidentTax,
  emptyDeductionInputs,
  emptyTaxCreditInputs,
  housingLoanTransferOf,
  residentDividendCredit,
  residentEarthquakeInsuranceDeduction,
  residentLifeInsuranceDeduction,
  residentLifeInsuranceNewFormula,
  residentLifeInsuranceOldFormula,
  residentOldLongTermDamageFormula,
} from "../src/index";

const social800k = { ...emptyDeductionInputs, socialInsurancePaid: 800_000 };

describe("住民税の所得控除と課税所得", () => {
  test("基礎控除は 43万円、社会保険料は全額。課税所得は 1,000円未満切捨て", () => {
    const result = computeResidentTax({
      year: 2025,
      totalIncome: 6_000_000,
      deductions: social800k,
      taxCredits: { ...emptyTaxCreditInputs },
      furusatoDonations: 0,
    });
    expect(result.deductions.basic).toBe(430_000);
    expect(result.deductionsTotal).toBe(1_230_000);
    expect(result.taxableIncome).toBe(4_770_000);
    expect(result.incomeLevyBeforeCredits).toBe(477_000);
    // 人的控除差額は基礎控除分の一律 5万円のみ
    expect(result.personalDeductionDifferenceTotal).toBe(50_000);
    // 調整控除: 課税所得 200万円超 → {5万円 − (477万円 − 200万円)} は負なので 5万円 × 5%
    expect(result.adjustmentCredit).toBe(2_500);
    expect(result.incomeLevy).toBe(474_500);
  });

  test("配偶者控除 33万円・扶養控除 33万円（住民税の額）", () => {
    const result = computeResidentTax({
      year: 2025,
      totalIncome: 2_500_000,
      deductions: {
        ...emptyDeductionInputs,
        socialInsurancePaid: 300_000,
        spouseCategory: "general",
        dependents: { general: 1, specific: 0, elderly: 0, elderlyCohabiting: 0 },
      },
      taxCredits: { ...emptyTaxCreditInputs },
      furusatoDonations: 0,
    });
    expect(result.deductions.spouse).toBe(330_000);
    expect(result.deductions.dependents).toBe(330_000);
    expect(result.taxableIncome).toBe(1_110_000);
    // 人的控除差額: 基礎 5万円 ＋ 配偶者 5万円 ＋ 扶養（一般）5万円
    expect(result.personalDeductionDifferenceTotal).toBe(150_000);
    // 調整控除: 課税所得 200万円以下 → min(15万円, 111万円) × 5%
    expect(result.adjustmentCredit).toBe(7_500);
    expect(result.incomeLevy).toBe(103_500);
  });

  test("扶養控除は特定 45万円・同居老親 45万円、差額は 18万円・13万円", () => {
    const result = computeResidentTax({
      year: 2025,
      totalIncome: 5_000_000,
      deductions: {
        ...emptyDeductionInputs,
        socialInsurancePaid: 500_000,
        dependents: { general: 0, specific: 1, elderly: 0, elderlyCohabiting: 1 },
      },
      taxCredits: { ...emptyTaxCreditInputs },
      furusatoDonations: 0,
    });
    expect(result.deductions.dependents).toBe(900_000);
    expect(result.personalDeductionDifferenceTotal).toBe(360_000);
    expect(result.incomeLevy).toBe(314_500);
  });

  test("配偶者特別控除（住民税）は配偶者所得 100万円以下の帯で 33万円、差額は所得税との差", () => {
    const result = computeResidentTax({
      year: 2025,
      totalIncome: 8_000_000,
      deductions: { ...emptyDeductionInputs, spouseTotalIncome: 980_000 },
      taxCredits: { ...emptyTaxCreditInputs },
      furusatoDonations: 0,
    });
    // 所得税は 36万円、住民税は 33万円 → 差額 3万円が人的控除差額に入る
    expect(result.deductions.spouseSpecial).toBe(330_000);
    expect(result.personalDeductionDifferenceTotal).toBe(80_000);
  });

  test("特定親族特別控除（住民税）は令和7年分から。令和6年分は制度なし", () => {
    const base = {
      totalIncome: 6_000_000,
      deductions: { ...emptyDeductionInputs, specialRelativeTotalIncome: 900_000 },
      taxCredits: { ...emptyTaxCreditInputs },
      furusatoDonations: 0,
    };
    expect(computeResidentTax({ ...base, year: 2025 }).deductions.specialRelative).toBe(450_000);
    expect(computeResidentTax({ ...base, year: 2024 }).deductions.specialRelative).toBe(0);
    const at100 = computeResidentTax({
      ...base,
      year: 2025,
      deductions: { ...emptyDeductionInputs, specialRelativeTotalIncome: 1_000_000 },
    });
    expect(at100.deductions.specialRelative).toBe(410_000);
  });
});

describe("住民税の生命保険料控除・地震保険料控除", () => {
  test("新契約の算式（12,000円以下は全額、32,000円以下は ×1/2＋6,000円、上限 28,000円）", () => {
    expect(residentLifeInsuranceNewFormula(12_000)).toBe(12_000);
    expect(residentLifeInsuranceNewFormula(32_000)).toBe(22_000);
    expect(residentLifeInsuranceNewFormula(56_000)).toBe(28_000);
    expect(residentLifeInsuranceNewFormula(100_000)).toBe(28_000);
  });

  test("旧契約の算式（15,000円以下は全額、40,000円以下は ×1/2＋7,500円、上限 35,000円）", () => {
    expect(residentLifeInsuranceOldFormula(15_000)).toBe(15_000);
    expect(residentLifeInsuranceOldFormula(40_000)).toBe(27_500);
    expect(residentLifeInsuranceOldFormula(70_000)).toBe(35_000);
  });

  test("新旧両方がある区分は max(旧のみ, min(新旧合計, 28,000円))、全体の上限は 70,000円", () => {
    const deduction = residentLifeInsuranceDeduction({
      newGeneral: 80_000,
      newCareMedical: 20_000,
      newPension: 0,
      oldGeneral: 100_000,
      oldPension: 0,
    });
    // 一般: max(35,000, min(28,000 + 35,000, 28,000)) = 35,000 / 介護医療: 16,000
    expect(deduction).toBe(51_000);
  });

  test("地震保険料は ×1/2（上限 25,000円）、旧長期は上限 10,000円、合計の上限は 25,000円", () => {
    expect(residentOldLongTermDamageFormula(5_000)).toBe(5_000);
    expect(residentOldLongTermDamageFormula(15_000)).toBe(10_000);
    expect(
      residentEarthquakeInsuranceDeduction({ earthquake: 30_000, oldLongTerm: 10_000 }),
    ).toBe(22_500);
    expect(
      residentEarthquakeInsuranceDeduction({ earthquake: 60_000, oldLongTerm: 20_000 }),
    ).toBe(25_000);
  });
});

describe("住民税の税額控除", () => {
  test("寄附金税額控除の基本分は（寄附金合計 − 2,000円）× 10%", () => {
    const result = computeResidentTax({
      year: 2025,
      totalIncome: 6_000_000,
      deductions: { ...social800k, donationsTotal: 100_000 },
      taxCredits: { ...emptyTaxCreditInputs },
      furusatoDonations: 100_000,
    });
    expect(result.donationBasicCredit).toBe(9_800);
  });

  test("特例分は（ふるさと納税額 − 2,000円）×（90% − 所得税率 × 1.021）", () => {
    const result = computeResidentTax({
      year: 2025,
      totalIncome: 6_000_000,
      deductions: { ...social800k, donationsTotal: 100_000 },
      taxCredits: { ...emptyTaxCreditInputs },
      furusatoDonations: 100_000,
    });
    // 課税所得 477万円 − 人的控除差額 5万円 −（所得税の基礎控除 63万円 − 48万円）
    // = 457万円 → 限界税率 20% → 特例分の率 69.58%
    expect(result.donationSpecialRate).toBeCloseTo(0.6958, 10);
    expect(result.donationSpecialCredit).toBe(68_188);
    expect(result.incomeLevy).toBe(396_500);
  });

  test("特例分は調整控除後の所得割額の 20% が上限", () => {
    const result = computeResidentTax({
      year: 2025,
      totalIncome: 6_000_000,
      deductions: { ...social800k, donationsTotal: 300_000 },
      taxCredits: { ...emptyTaxCreditInputs },
      furusatoDonations: 300_000,
    });
    // （47.7万円 − 0.25万円）× 20% = 94,900円が上限（算式どおりなら 207,348円）
    expect(result.donationSpecialCap).toBe(94_900);
    expect(result.donationSpecialCredit).toBe(94_900);
    expect(result.incomeLevy).toBe(349_800);
  });

  test("配当控除（住民税）は 2.8%・1.4%、1,000万円超の部分は半率", () => {
    expect(residentDividendCredit(1_000_000, 0, 5_000_000)).toBe(28_000);
    expect(residentDividendCredit(1_000_000, 1_000_000, 5_000_000)).toBe(42_000);
    // 課税総所得金額等 1,100万円・配当 200万円: 100万円分が 2.8%、残り 100万円分が 1.4%
    expect(residentDividendCredit(2_000_000, 0, 11_000_000)).toBe(42_000);
  });

  test("住宅借入金等特別控除の移転分は、所得税で控除しきれない額が上限", () => {
    const income = computeIncomeTax({
      year: 2025,
      totalIncome: 6_000_000,
      deductions: social800k,
      taxCredits: {
        ...emptyTaxCreditInputs,
        housingLoanBalance: 80_000_000,
        housingLoanLimit: 560_000,
        housingLoanRate: 0.007,
      },
    });
    const transfer = housingLoanTransferOf(income);
    // 所得税額 486,500円に対し控除可能額 560,000円 → 未吸収 73,500円
    expect(transfer.potential).toBe(560_000);
    expect(transfer.absorbedByIncomeTax).toBe(486_500);
    const result = computeResidentTax({
      year: 2025,
      totalIncome: 6_000_000,
      deductions: social800k,
      taxCredits: { ...emptyTaxCreditInputs },
      furusatoDonations: 0,
      housingLoanTransfer: transfer,
    });
    expect(result.housingLoanCredit).toBe(73_500);
    expect(result.incomeLevy).toBe(401_000);
  });

  test("申告分離課税の所得割は 5% で、特例分の上限の基礎に含まれる", () => {
    const result = computeResidentTax({
      year: 2025,
      totalIncome: 6_000_000,
      deductions: social800k,
      taxCredits: { ...emptyTaxCreditInputs },
      separateTaxation: { stockIncome: 2_000_000, dividendIncome: 0 },
      furusatoDonations: 0,
    });
    expect(result.taxableSeparateStocks).toBe(2_000_000);
    expect(result.incomeLevyBeforeCredits).toBe(577_000);
    expect(result.donationSpecialCap).toBe(114_900);
  });
});
