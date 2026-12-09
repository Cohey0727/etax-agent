/**
 * residentTax.ts — 個人住民税の所得割額の計算（純粋関数群）。
 *
 * 所得税（deductions.ts）と同じ入力（所得・所得控除・税額控除）から、
 * 住民税の所得控除 → 課税所得 → 所得割額 → 税額控除（調整控除・配当控除・
 * 寄附金税額控除・住宅借入金等特別控除の移転分）→ 所得割額を求める。
 * 均等割は扱わない。住民税は年分の所得に対して翌年度に課税されるが、
 * 年度パラメータは taxParameters の年分の表に寄せて持つ。
 *
 * 根拠（地方税法・自治体の計算表で確認）:
 * - 所得控除の額は所得税と異なる（基礎控除 43万円・配偶者控除 33万円・
 *   扶養控除 33万円など）。年度ごとの額は taxParameters の resident が持つ。
 * - 生命保険料控除: 新契約は区分ごと上限 28,000円（12,000円以下は全額、
 *   32,000円以下は ×1/2＋6,000円、56,000円以下は ×1/4＋14,000円）、
 *   旧契約は上限 35,000円（15,000円以下は全額、40,000円以下は ×1/2＋7,500円、
 *   70,000円以下は ×1/4＋17,500円）。新旧両方がある区分は
 *   max(旧契約のみ, min(新旧の合計, 28,000円))。全体の上限は 70,000円。
 * - 地震保険料控除: 地震保険料 × 1/2（上限 25,000円）。旧長期損害保険料は
 *   5,000円以下は全額、15,000円以下は ×1/2＋2,500円、上限 10,000円。
 *   合計の上限は 25,000円。
 * - 寄附金は住民税では所得控除にならず、税額控除（寄附金税額控除）で扱う。
 * - 所得割の税率: 総合課税分 10%、申告分離課税（株式等・上場配当）は各 5%。
 *   課税所得金額は 1,000円未満切捨て、所得割額は 100円未満切捨て。
 * - 調整控除: 合計所得金額 2,500万円以下の場合に、所得税と住民税の
 *   人的控除額の差に基づき、合計課税所得金額（課税総所得金額。申告分離課税分は
 *   含まない）が 200万円以下なら min(差額合計, 合計課税所得金額) × 5%、
 *   200万円超なら {差額合計 − (合計課税所得金額 − 200万円)} × 5%
 *   （5万円未満は 5万円として計算する = 2,500円が下限）。
 *   基礎控除の差額は実際の差額ではなく一律 5万円として計算する。
 * - 配当控除（住民税）: 剰余金配当等 2.8%・証券投資信託 1.4%
 *   （課税総所得金額等の 1,000万円以下の部分）、超過部分は半率。
 *   1,000万円の枠への充当順は所得税と同じ。
 * - 寄附金税額控除: 基本分 =（対象寄附金額 − 2,000円）× 10%
 *   （対象寄附金額は総所得金額等の 30% が上限。ふるさと納税以外の寄附金は
 *   条例で指定された寄附金として扱う）。
 *   特例分（ふるさと納税）=（ふるさと納税額 − 2,000円）×
 *   （90% − 所得税の限界税率 × 1.021）、上限は調整控除後の所得割額の 20%。
 *   特例分の限界税率は、課税総所得金額 − 人的控除差調整額の合計 −
 *   max(所得税の基礎控除額 − 48万円, 0) を所得税の課税所得とみなして
 *   速算表から引く（自治体の賦課計算の方式）。総合課税分が無く
 *   申告分離課税のみの場合は分離課税の税率（本モジュールの範囲では 15%）。
 * - 住宅借入金等特別控除の移転分: 所得税で控除しきれなかった額と
 *   課税総所得金額等 × 率（年度パラメータ、上限つき）の小さい方。
 *
 * 前提・簡略化（呼び出し側の責任範囲）:
 * - 配偶者控除・扶養控除などは所得税と同じ入力（区分・人数）を使い、
 *   対象者の所得要件の確認は所得税側と同じく呼び出し側の前提とする。
 * - ひとり親控除の人的控除差額は 5万円で統一する（入力に性別を持たないため）。
 * - 退職所得・山林所得・土地建物等の譲渡所得は扱わない（既存モデルの範囲外）。
 * - 外国税額控除・配当割額控除は扱わない。
 */
import {
  DeductionInputs,
  EarthquakeInsurancePremiums,
  IncomeDeductionBreakdown,
  IncomeTaxResult,
  LifeInsurancePremiums,
  SeparateTaxationAmounts,
  TaxCreditInputs,
  casualtyLossDeduction,
  computeIncomeDeductions,
  incomeTaxBrackets,
  medicalDeduction,
} from "./deductions";
import { ResidentTaxParameters, lookupTier, taxParametersFor } from "./taxParameters";
import { assertFiniteAmount } from "./taxcalc";

/** 円未満を切り捨てる。浮動小数の誤差吸収つき。 */
function floorYen(x: number): number {
  return Math.floor(x + 1e-9);
}

/** 金額・人数の入力を非負の整数に正規化する。非有限数は例外にする。 */
function amount(x: number): number {
  assertFiniteAmount(x, "amount");
  const n = Math.trunc(x);
  return n > 0 ? n : 0;
}

// ---------------------------------------------------------------------------
// 生命保険料控除（住民税）
// ---------------------------------------------------------------------------

/** 住民税の生命保険料控除・新契約（平成24年1月1日以後締結）の計算式。区分ごとの上限は 28,000円。 */
export function residentLifeInsuranceNewFormula(premium: number): number {
  const p = amount(premium);
  if (p <= 12_000) return p;
  if (p <= 32_000) return Math.floor(p / 2) + 6_000;
  if (p <= 56_000) return Math.floor(p / 4) + 14_000;
  return 28_000;
}

/** 住民税の生命保険料控除・旧契約（平成23年12月31日以前締結）の計算式。区分ごとの上限は 35,000円。 */
export function residentLifeInsuranceOldFormula(premium: number): number {
  const p = amount(premium);
  if (p <= 15_000) return p;
  if (p <= 40_000) return Math.floor(p / 2) + 7_500;
  if (p <= 70_000) return Math.floor(p / 4) + 17_500;
  return 35_000;
}

/** 新旧両方の契約がある区分（一般・個人年金）の控除額。所得税側と同じ合算方式。 */
function residentLifeInsuranceCategoryDeduction(newPremium: number, oldPremium: number): number {
  const n = amount(newPremium);
  const o = amount(oldPremium);
  const newOnly = residentLifeInsuranceNewFormula(n);
  if (o <= 0) return newOnly;
  const oldOnly = residentLifeInsuranceOldFormula(o);
  if (n <= 0) return oldOnly;
  return Math.max(oldOnly, Math.min(newOnly + oldOnly, 28_000));
}

/** 住民税の生命保険料控除。全体の上限は 70,000円。 */
export function residentLifeInsuranceDeduction(premiums: LifeInsurancePremiums): number {
  const total =
    residentLifeInsuranceCategoryDeduction(premiums.newGeneral, premiums.oldGeneral) +
    residentLifeInsuranceNewFormula(premiums.newCareMedical) +
    residentLifeInsuranceCategoryDeduction(premiums.newPension, premiums.oldPension);
  return Math.min(total, 70_000);
}

// ---------------------------------------------------------------------------
// 地震保険料控除（住民税）
// ---------------------------------------------------------------------------

/** 住民税の旧長期損害保険料の計算式。上限は 10,000円。 */
export function residentOldLongTermDamageFormula(premium: number): number {
  const p = amount(premium);
  if (p <= 5_000) return p;
  if (p <= 15_000) return Math.floor(p / 2) + 2_500;
  return 10_000;
}

/** 住民税の地震保険料控除。地震部分は支払額の 1/2（上限 25,000円）、旧長期との合計も上限 25,000円。 */
export function residentEarthquakeInsuranceDeduction(
  premiums: EarthquakeInsurancePremiums,
): number {
  const eq = Math.min(Math.floor(amount(premiums.earthquake) / 2), 25_000);
  const lt = residentOldLongTermDamageFormula(premiums.oldLongTerm);
  return Math.min(eq + lt, 25_000);
}

// ---------------------------------------------------------------------------
// 配偶者控除・配偶者特別控除・特定親族特別控除（住民税）
// ---------------------------------------------------------------------------

/** 本人の合計所得金額の帯（配偶者控除・配偶者特別控除の列）。呼び出し側で 1,000万円以下を確認してから使う。 */
function taxpayerTierIndex(totalIncome: number): 0 | 1 | 2 {
  const t = amount(totalIncome);
  return t <= 9_000_000 ? 0 : t <= 9_500_000 ? 1 : 2;
}

/** 住民税の配偶者控除。本人の合計所得金額で逓減する。 */
export function residentSpouseDeduction(
  params: ResidentTaxParameters,
  category: DeductionInputs["spouseCategory"],
  totalIncome: number,
): number {
  if (category === "none") return 0;
  if (category !== "general" && category !== "elderly") {
    throw new Error(`未知の配偶者区分です: ${JSON.stringify(category)} (none / general / elderly)`);
  }
  if (amount(totalIncome) > 10_000_000) return 0;
  return params.spouseDeductionAmounts[category][taxpayerTierIndex(totalIncome)] as number;
}

/**
 * 住民税の配偶者特別控除。配偶者の合計所得金額が配偶者控除の要件
 * （年度パラメータの spouseIncomeLimit）を超え 133万円以下のときに段階適用。
 */
export function residentSpouseSpecialDeduction(
  params: ResidentTaxParameters,
  year: number,
  spouseTotalIncome: number | null,
  totalIncome: number,
): number {
  if (spouseTotalIncome === null) return 0;
  const s = amount(spouseTotalIncome);
  if (s <= taxParametersFor(year).spouseIncomeLimit) return 0;
  if (amount(totalIncome) > 10_000_000) return 0;
  const idx = taxpayerTierIndex(totalIncome);
  for (const tier of params.spouseSpecialTiers) {
    if (s <= tier.upTo) return tier.amounts[idx] as number;
  }
  return 0;
}

/** 住民税の特定親族特別控除。段階表が無い年分は 0。対象が複数いる場合は呼び出し側で合算すること。 */
export function residentSpecialRelativeDeduction(
  params: ResidentTaxParameters,
  year: number,
  relativeTotalIncome: number | null,
): number {
  if (relativeTotalIncome === null) return 0;
  if (!params.specialRelativeTiers) return 0;
  const s = amount(relativeTotalIncome);
  if (s <= taxParametersFor(year).specialRelativeLowerBound) return 0;
  return lookupTier(params.specialRelativeTiers, s);
}

// ---------------------------------------------------------------------------
// 所得控除の合算（住民税）
// ---------------------------------------------------------------------------

export interface ResidentDeductionBreakdown {
  casualtyLoss: number;
  medical: number;
  socialInsurance: number;
  smallBusinessMutualAid: number;
  lifeInsurance: number;
  earthquakeInsurance: number;
  disability: number;
  widow: number;
  singleParent: number;
  workingStudent: number;
  spouse: number;
  spouseSpecial: number;
  dependents: number;
  specialRelative: number;
  basic: number;
  /** 所得控除の合計 */
  total: number;
}

/**
 * 住民税の所得控除の内訳と合計。雑損・医療費・社会保険料・小規模企業共済等は
 * 所得税と同額（医療費控除の足切り・雑損控除の割合も同じ算式）で、既存の
 * 計算をそのまま使う。寄附金は住民税では所得控除にならない（税額控除で扱う）。
 * grandTotalIncome の意味は computeIncomeDeductions と同じ。
 */
export function computeResidentDeductions(
  year: number,
  totalIncome: number,
  inputs: DeductionInputs,
  grandTotalIncome?: number,
): ResidentDeductionBreakdown {
  const params = taxParametersFor(year);
  const rp = params.resident;
  const t = amount(totalIncome);
  const tg = grandTotalIncome !== undefined ? amount(grandTotalIncome) : t;
  const withinSingleParentLimit = tg <= params.singleParentWidowIncomeLimit;
  const singleParent =
    inputs.isSingleParent && withinSingleParentLimit ? rp.singleParentDeduction : 0;
  const widow =
    inputs.isWidow && !inputs.isSingleParent && withinSingleParentLimit ? rp.widowDeduction : 0;
  const workingStudent =
    inputs.isWorkingStudent && tg <= rp.workingStudentLimit ? rp.workingStudentDeduction : 0;
  const spouseOverLimit =
    inputs.spouseTotalIncome !== null &&
    amount(inputs.spouseTotalIncome) > params.spouseIncomeLimit;
  const breakdown: ResidentDeductionBreakdown = {
    casualtyLoss: inputs.casualtyLoss ? casualtyLossDeduction(inputs.casualtyLoss, tg) : 0,
    medical: medicalDeduction(inputs.medicalExpensesPaid, inputs.medicalReimbursement, tg),
    socialInsurance: amount(inputs.socialInsurancePaid),
    smallBusinessMutualAid: amount(inputs.smallBusinessMutualAidPaid),
    lifeInsurance: residentLifeInsuranceDeduction(inputs.lifeInsurance),
    earthquakeInsurance: residentEarthquakeInsuranceDeduction(inputs.earthquakeInsurance),
    disability:
      amount(inputs.disability.general) * rp.disabilityAmounts.general +
      amount(inputs.disability.special) * rp.disabilityAmounts.special +
      amount(inputs.disability.specialCohabiting) * rp.disabilityAmounts.specialCohabiting,
    widow,
    singleParent,
    workingStudent,
    spouse: spouseOverLimit ? 0 : residentSpouseDeduction(rp, inputs.spouseCategory, tg),
    spouseSpecial: residentSpouseSpecialDeduction(rp, year, inputs.spouseTotalIncome, tg),
    dependents:
      amount(inputs.dependents.general) * rp.dependentAmounts.general +
      amount(inputs.dependents.specific) * rp.dependentAmounts.specific +
      amount(inputs.dependents.elderly) * rp.dependentAmounts.elderly +
      amount(inputs.dependents.elderlyCohabiting) * rp.dependentAmounts.elderlyCohabiting,
    specialRelative: residentSpecialRelativeDeduction(
      rp,
      year,
      inputs.specialRelativeTotalIncome,
    ),
    basic: lookupTier(rp.basicDeductionTiers, tg),
    total: 0,
  };
  breakdown.total =
    breakdown.casualtyLoss +
    breakdown.medical +
    breakdown.socialInsurance +
    breakdown.smallBusinessMutualAid +
    breakdown.lifeInsurance +
    breakdown.earthquakeInsurance +
    breakdown.disability +
    breakdown.widow +
    breakdown.singleParent +
    breakdown.workingStudent +
    breakdown.spouse +
    breakdown.spouseSpecial +
    breakdown.dependents +
    breakdown.specialRelative +
    breakdown.basic;
  return breakdown;
}

// ---------------------------------------------------------------------------
// 人的控除額の差（調整控除・特例分の税率の算定用）
// ---------------------------------------------------------------------------

/** 配偶者控除の人的控除差額。[本人の合計所得金額 900万円以下, 950万円以下, 1,000万円以下] の順。 */
const spouseDifferenceAmounts = {
  general: [50_000, 40_000, 20_000],
  elderly: [100_000, 60_000, 30_000],
} as const;

/**
 * 所得税と住民税の人的控除額の差の合計額。調整控除と、寄附金税額控除の
 * 特例分の税率の算定に使う。基礎控除の差額は実際の差額ではなく一律
 * 5万円（合計所得金額 2,500万円以下の場合）。配偶者特別控除・
 * 特定親族特別控除の差額は、両税の控除額そのものの差で求める。
 */
export function personalDeductionDifferenceTotal(
  inputs: DeductionInputs,
  incomeDeductions: IncomeDeductionBreakdown,
  residentDeductions: ResidentDeductionBreakdown,
  grandTotalIncome: number,
): number {
  const tg = amount(grandTotalIncome);
  let total = 0;
  if (tg <= 25_000_000) total += 50_000;
  total +=
    amount(inputs.disability.general) * 10_000 +
    amount(inputs.disability.special) * 100_000 +
    amount(inputs.disability.specialCohabiting) * 220_000;
  if (residentDeductions.widow > 0) total += 10_000;
  if (residentDeductions.singleParent > 0) total += 50_000;
  if (residentDeductions.workingStudent > 0) total += 10_000;
  if (incomeDeductions.spouse > 0 && inputs.spouseCategory !== "none" && tg <= 10_000_000) {
    total += spouseDifferenceAmounts[inputs.spouseCategory][taxpayerTierIndex(tg)] as number;
  }
  total += Math.max(incomeDeductions.spouseSpecial - residentDeductions.spouseSpecial, 0);
  total +=
    amount(inputs.dependents.general) * 50_000 +
    amount(inputs.dependents.specific) * 180_000 +
    amount(inputs.dependents.elderly) * 100_000 +
    amount(inputs.dependents.elderlyCohabiting) * 130_000;
  total += Math.max(incomeDeductions.specialRelative - residentDeductions.specialRelative, 0);
  return total;
}

// ---------------------------------------------------------------------------
// 配当控除（住民税）
// ---------------------------------------------------------------------------

/**
 * 住民税の配当控除。課税総所得金額等のうち 1,000万円以下の部分に対応する
 * 配当等は 剰余金配当等 2.8%・証券投資信託 1.4%、超過部分は半率。
 * 1,000万円の枠への充当順は所得税と同じ。
 */
export function residentDividendCredit(
  dividendCorporate: number,
  dividendTrust: number,
  taxableTotalIncome: number,
): number {
  const corp = amount(dividendCorporate);
  const trust = amount(dividendTrust);
  if (corp + trust <= 0) return 0;
  const baseWithoutDividend = Math.max(amount(taxableTotalIncome) - corp - trust, 0);
  let band = Math.max(10_000_000 - baseWithoutDividend, 0);
  const corpFull = Math.min(corp, band);
  band -= corpFull;
  const trustFull = Math.min(trust, band);
  // 率は 2.8% / 1.4% / 1.4% / 0.7% — 1,000 分率の整数演算で求める
  const numerator =
    corpFull * 28 + trustFull * 14 + (corp - corpFull) * 14 + (trust - trustFull) * 7;
  return Math.floor(numerator / 1000);
}

// ---------------------------------------------------------------------------
// 住宅借入金等特別控除の住民税への移転
// ---------------------------------------------------------------------------

/** 所得税側の住宅借入金等特別控除の情報（住民税への移転の計算用）。 */
export interface HousingLoanTransfer {
  /** 控除可能額（所得税の計算で求めた住宅借入金等特別控除の額） */
  potential: number;
  /** 所得税で吸収された額 */
  absorbedByIncomeTax: number;
}

/**
 * 所得税の計算結果から、住民税への移転の計算に使う情報を求める。
 * 吸収された額は、住宅借入金等特別控除が他の税額控除（外国税額控除を除く）の
 * 後に適用されるものとして求める。
 */
export function housingLoanTransferOf(result: IncomeTaxResult): HousingLoanTransfer {
  const potential = result.taxCredits.housingLoan;
  const otherCredits =
    result.taxCredits.total - result.taxCredits.foreignTax - result.taxCredits.housingLoan;
  const available = Math.max(result.incomeTaxBase - otherCredits, 0);
  return { potential, absorbedByIncomeTax: Math.min(potential, available) };
}

// ---------------------------------------------------------------------------
// 所得割額
// ---------------------------------------------------------------------------

export interface ResidentTaxInput {
  year: number;
  /** 合計所得金額のうち総合課税分（所得税と同額） */
  totalIncome: number;
  deductions: DeductionInputs;
  taxCredits: TaxCreditInputs;
  /** 申告分離課税の所得（所得税と同額）。省略時は分離課税なし */
  separateTaxation?: SeparateTaxationAmounts;
  /** 寄附金のうち、ふるさと納税（都道府県・市区町村への寄附）の額 */
  furusatoDonations: number;
  /** 所得税側の住宅借入金等特別控除の情報。省略時は住民税への移転なし */
  housingLoanTransfer?: HousingLoanTransfer;
}

export interface ResidentTaxResult {
  year: number;
  deductions: ResidentDeductionBreakdown;
  /** 所得控除の合計 */
  deductionsTotal: number;
  /** 課税総所得金額（総合課税分、1,000円未満切捨て後） */
  taxableIncome: number;
  /** 課税株式等譲渡所得金額（申告分離、控除配分後・1,000円未満切捨て後） */
  taxableSeparateStocks: number;
  /** 課税上場株式等の配当等の金額（申告分離、控除配分後・1,000円未満切捨て後） */
  taxableSeparateDividends: number;
  /** 所得割額（税額控除前） */
  incomeLevyBeforeCredits: number;
  /** 所得税と住民税の人的控除額の差の合計額 */
  personalDeductionDifferenceTotal: number;
  /** 調整控除 */
  adjustmentCredit: number;
  /** 配当控除（住民税） */
  dividendCredit: number;
  /** 寄附金税額控除の基本分 */
  donationBasicCredit: number;
  /** 寄附金税額控除の特例分（ふるさと納税） */
  donationSpecialCredit: number;
  /** 特例分の率（（寄附金額 − 2,000円）に掛ける率） */
  donationSpecialRate: number;
  /** 特例分の上限額（調整控除後の所得割額 × 20%） */
  donationSpecialCap: number;
  /** 住宅借入金等特別控除（住民税への移転分） */
  housingLoanCredit: number;
  /** 所得割額（税額控除後、100円未満切捨て） */
  incomeLevy: number;
}

/** 所得税の速算表の限界税率（課税所得金額に対する税率）。 */
function marginalIncomeTaxRate(taxableIncome: number): number {
  const t = amount(taxableIncome);
  if (t <= 0) return 0;
  for (const bracket of incomeTaxBrackets) {
    if (t <= bracket.upTo) return bracket.rate;
  }
  return 0.45;
}

/**
 * 個人住民税の所得割額の全計算: 所得控除 → 課税所得 → 所得割額 →
 * 税額控除（調整控除・配当控除・寄附金税額控除・住宅借入金等特別控除の
 * 移転分）→ 所得割額（100円未満切捨て）。均等割は含まない。
 */
export function computeResidentTax(input: ResidentTaxInput): ResidentTaxResult {
  const year = Math.trunc(input.year || 0);
  const rp = taxParametersFor(year).resident;
  const totalIncome = amount(input.totalIncome);
  const separateStocks = amount(input.separateTaxation?.stockIncome ?? 0);
  const separateDividends = amount(input.separateTaxation?.dividendIncome ?? 0);
  const grandTotalIncome = totalIncome + separateStocks + separateDividends;
  const deductions = computeResidentDeductions(
    year,
    totalIncome,
    input.deductions,
    grandTotalIncome,
  );
  const incomeDeductions = computeIncomeDeductions(
    year,
    totalIncome,
    input.deductions,
    grandTotalIncome,
  );
  const taxableRaw = Math.max(totalIncome - deductions.total, 0);
  const taxableIncome = Math.floor(taxableRaw / 1000) * 1000;
  // 所得控除の配分は所得税と同じ（総合課税分 → 株式等 → 上場配当の順）
  let excessDeductions = Math.max(deductions.total - totalIncome, 0);
  const stocksAfterDeductions = Math.max(separateStocks - excessDeductions, 0);
  excessDeductions = Math.max(excessDeductions - separateStocks, 0);
  const dividendsAfterDeductions = Math.max(separateDividends - excessDeductions, 0);
  const taxableSeparateStocks = Math.floor(stocksAfterDeductions / 1000) * 1000;
  const taxableSeparateDividends = Math.floor(dividendsAfterDeductions / 1000) * 1000;
  // 所得割額（税額控除前）: 総合課税分 10%、申告分離課税分は各 5%
  const incomeLevyBeforeCredits =
    Math.floor(taxableIncome / 10) +
    Math.floor((taxableSeparateStocks * 5) / 100) +
    Math.floor((taxableSeparateDividends * 5) / 100);
  const differenceTotal = personalDeductionDifferenceTotal(
    input.deductions,
    incomeDeductions,
    deductions,
    grandTotalIncome,
  );
  // 調整控除（合計課税所得金額 = 課税総所得金額。申告分離課税分は含まない）
  let adjustmentCredit = 0;
  if (grandTotalIncome <= 25_000_000) {
    if (taxableIncome <= 2_000_000) {
      adjustmentCredit = floorYen(Math.min(differenceTotal, taxableIncome) * 0.05);
    } else {
      adjustmentCredit = floorYen(
        Math.max(differenceTotal - (taxableIncome - 2_000_000), 50_000) * 0.05,
      );
    }
  }
  const taxableForCredits = taxableIncome + taxableSeparateStocks + taxableSeparateDividends;
  const dividendCredit = residentDividendCredit(
    input.taxCredits.dividendCorporate,
    input.taxCredits.dividendTrust,
    taxableForCredits,
  );
  // 寄附金税額控除: 基本分は寄附金合計（総所得金額等の 30% が上限）から
  // 2,000円を差し引いた額の 10%
  const donationsTotal = amount(input.deductions.donationsTotal);
  const furusatoDonations = Math.min(amount(input.furusatoDonations), donationsTotal);
  const donationCapTotal = Math.floor((grandTotalIncome * 3) / 10);
  const eligibleDonations = Math.min(donationsTotal, donationCapTotal);
  const donationBasicCredit = floorYen(Math.max(eligibleDonations - 2_000, 0) * 0.1);
  // 特例分: 税率は自治体の賦課計算の方式で求める（寄附金は住民税の課税所得を
  // 減らさないため、税率は寄附金額に依存しない）
  const rateBase =
    taxableIncome - differenceTotal - Math.max(incomeDeductions.basic - 480_000, 0);
  const marginalRate =
    rateBase > 0
      ? marginalIncomeTaxRate(rateBase)
      : separateStocks + separateDividends > 0
        ? 0.15
        : 0;
  const donationSpecialRate = Math.max(0.9 - marginalRate * 1.021, 0);
  const donationSpecialCap = floorYen(
    Math.max(incomeLevyBeforeCredits - adjustmentCredit, 0) * 0.2,
  );
  const furusatoEligible = Math.min(furusatoDonations, donationCapTotal);
  const donationSpecialCredit = Math.min(
    floorYen(Math.max(furusatoEligible - 2_000, 0) * donationSpecialRate),
    donationSpecialCap,
  );
  // 住宅借入金等特別控除の住民税への移転分
  let housingLoanCredit = 0;
  if (input.housingLoanTransfer) {
    const unused = Math.max(
      amount(input.housingLoanTransfer.potential) -
        amount(input.housingLoanTransfer.absorbedByIncomeTax),
      0,
    );
    const capByIncome = Math.min(
      floorYen(taxableForCredits * rp.housingLoanTransferRate),
      rp.housingLoanTransferCap,
    );
    housingLoanCredit = Math.min(unused, capByIncome);
  }
  const incomeLevyRaw = Math.max(
    incomeLevyBeforeCredits -
      adjustmentCredit -
      dividendCredit -
      donationBasicCredit -
      donationSpecialCredit -
      housingLoanCredit,
    0,
  );
  const incomeLevy = Math.floor(incomeLevyRaw / 100) * 100;
  return {
    year,
    deductions,
    deductionsTotal: deductions.total,
    taxableIncome,
    taxableSeparateStocks,
    taxableSeparateDividends,
    incomeLevyBeforeCredits,
    personalDeductionDifferenceTotal: differenceTotal,
    adjustmentCredit,
    dividendCredit,
    donationBasicCredit,
    donationSpecialCredit,
    donationSpecialRate,
    donationSpecialCap,
    housingLoanCredit,
    incomeLevy,
  };
}
