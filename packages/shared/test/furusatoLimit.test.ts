/**
 * furusatoLimit.test.ts — ふるさと納税の控除上限額の検証（bun test）。
 * 検証する主な性質（シミュレーション方式）:
 *   (a) 上限の内側では自己負担がちょうど 2,000円になる（所得税の寄附金控除・
 *       住民税の基本分・特例分の合計が（寄付額 − 2,000円）と一致するため）
 *   (b) 上限は特例分の上限（調整控除後の住民税所得割額の 20%）で決まる
 *   (c) 住宅借入金等特別控除で所得税が 0 になる年は、所得税分の軽減が
 *       住民税への移転分の増加に化ける分だけ差し引かれ、上限が大きく下がる
 *   (d) 寄附済み額は上限そのものを変えず、残り枠だけが減る
 *   (e) 公開シミュレーターの既知例（総務省ポータルの目安表）と一致する
 */
import { describe, expect, test } from "bun:test";
import {
  computeFurusatoLimit,
  emptyDeductionInputs,
  emptyTaxCreditInputs,
  salaryIncomeAmount,
} from "../src/index";

const social800k = { ...emptyDeductionInputs, socialInsurancePaid: 800_000 };

describe("ふるさと納税の控除上限額", () => {
  test("上限は特例分の 20% 上限で決まり、自己負担はちょうど 2,000円", () => {
    // 合計所得 600万円・社会保険料 80万円（令和7年分）。住民税の課税所得
    // 477万円・所得割 477,000円・調整控除 2,500円 → 特例分の上限 94,900円。
    // 特例分の率 69.58% から上限額は 138,575円（手計算と一致）。
    const result = computeFurusatoLimit({
      year: 2025,
      totalIncome: 6_000_000,
      deductions: social800k,
      taxCredits: { ...emptyTaxCreditInputs },
      furusatoDonated: 0,
    });
    expect(result.limit).toBe(138_575);
    expect(result.breakdown.selfBurden).toBe(2_000);
    expect(result.breakdown.residentSpecialRate).toBeCloseTo(0.6958, 10);
    expect(result.breakdown.residentSpecialCredit).toBe(94_900);
    expect(result.breakdown.residentBasicCredit).toBe(13_657);
    expect(result.breakdown.incomeTaxSaving).toBe(27_975);
    expect(result.remaining).toBe(138_575);
  });

  test("令和6年分でも同じ構造で計算できる", () => {
    const result = computeFurusatoLimit({
      year: 2024,
      totalIncome: 6_000_000,
      deductions: social800k,
      taxCredits: { ...emptyTaxCreditInputs },
      furusatoDonated: 0,
    });
    expect(result.limit).toBe(138_575);
    expect(result.breakdown.selfBurden).toBe(2_000);
  });

  test("高所得では特例分の率が下がり、上限は特例分の上限で決まる", () => {
    // 合計所得 2,000万円・社会保険料 200万円（令和7年分）。限界税率 33% →
    // 特例分の率 56.307%、特例分の上限 350,900円。
    const result = computeFurusatoLimit({
      year: 2025,
      totalIncome: 20_000_000,
      deductions: { ...emptyDeductionInputs, socialInsurancePaid: 2_000_000 },
      taxCredits: { ...emptyTaxCreditInputs },
      furusatoDonated: 0,
    });
    expect(result.limit).toBe(625_544);
    expect(result.breakdown.selfBurden).toBe(2_000);
    expect(result.breakdown.residentSpecialRate).toBeCloseTo(0.56307, 10);
    expect(result.breakdown.residentSpecialCredit).toBe(350_900);
  });

  test("住宅借入金等特別控除で所得税が 0 の年は上限が大きく下がる", () => {
    // 控除可能額 560,000円 > 所得税額 486,500円。所得税分の軽減は 0 で、
    // 寄付による所得税額の減少は住民税への移転分の増加（上限 136,500円）に
    // 化けるため、実効の軽減率が下がり上限は 43,300円まで下がる。
    const result = computeFurusatoLimit({
      year: 2025,
      totalIncome: 6_000_000,
      deductions: social800k,
      taxCredits: {
        ...emptyTaxCreditInputs,
        housingLoanBalance: 80_000_000,
        housingLoanLimit: 560_000,
        housingLoanRate: 0.007,
      },
      furusatoDonated: 0,
    });
    expect(result.limit).toBe(43_300);
    expect(result.breakdown.selfBurden).toBe(2_000);
    expect(result.breakdown.incomeTaxSaving).toBe(0);
    expect(result.residentTaxAtLimit.housingLoanCredit).toBe(81_900);
  });

  test("寄附済み額は上限を変えず、残り枠だけが減る", () => {
    const result = computeFurusatoLimit({
      year: 2025,
      totalIncome: 6_000_000,
      deductions: { ...social800k, donationsTotal: 100_000 },
      taxCredits: { ...emptyTaxCreditInputs },
      furusatoDonated: 100_000,
    });
    expect(result.limit).toBe(138_575);
    expect(result.remaining).toBe(38_575);
    expect(result.otherDonations).toBe(0);
  });

  test("ふるさと納税以外の寄附金は otherDonations として切り分けられる", () => {
    const result = computeFurusatoLimit({
      year: 2025,
      totalIncome: 6_000_000,
      deductions: { ...social800k, donationsTotal: 150_000 },
      taxCredits: { ...emptyTaxCreditInputs },
      furusatoDonated: 100_000,
    });
    expect(result.otherDonations).toBe(50_000);
    expect(result.remaining).toBe(Math.max(result.limit - 100_000, 0));
    expect(result.breakdown.selfBurden).toBeLessThanOrEqual(2_000);
  });

  test("所得が無ければ税の軽減は無く、上限は自己負担の 2,000円そのもの", () => {
    const result = computeFurusatoLimit({
      year: 2025,
      totalIncome: 0,
      deductions: { ...emptyDeductionInputs },
      taxCredits: { ...emptyTaxCreditInputs },
      furusatoDonated: 0,
    });
    expect(result.limit).toBe(2_000);
    expect(result.breakdown.selfBurden).toBe(2_000);
  });

  test("公開シミュレーターの既知例（総務省ポータルの目安表）と一致する", () => {
    // 給与収入 700万円・独身の目安は 108,000円（目安表は千円未満を切り捨てて
    // 表示する）。前提は目安表に合わせ、給与所得は給与所得控除で算出し、
    // 社会保険料は収入の 15% と仮置きする。
    const revenue = 7_000_000;
    const result = computeFurusatoLimit({
      year: 2025,
      totalIncome: salaryIncomeAmount(2025, revenue),
      deductions: {
        ...emptyDeductionInputs,
        socialInsurancePaid: Math.floor(revenue * 0.15),
      },
      taxCredits: { ...emptyTaxCreditInputs },
      furusatoDonated: 0,
    });
    expect(result.limit).toBe(108_449);
    expect(result.breakdown.selfBurden).toBe(2_000);
  });

  test("申告分離課税の所得がある場合も上限が計算できる", () => {
    const result = computeFurusatoLimit({
      year: 2025,
      totalIncome: 6_000_000,
      deductions: social800k,
      taxCredits: { ...emptyTaxCreditInputs },
      separateTaxation: { stockIncome: 2_000_000, dividendIncome: 0 },
      furusatoDonated: 0,
    });
    // 所得割が増えて特例分の上限が 114,900円に上がるため、上限は総合のみの
    // 138,575円より大きくなる
    expect(result.limit).toBeGreaterThan(138_575);
    expect(result.breakdown.selfBurden).toBeLessThanOrEqual(2_000);
    expect(result.residentTaxAtLimit.donationSpecialCap).toBe(114_900);
  });
});
