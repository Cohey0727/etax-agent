/**
 * taxParameters.ts — 年度ごとの税務パラメータ（定数テーブル＋提供層）。
 *
 * 設計ルール: 法改正で年度ごとに変わる数値
 * （控除額・段階表・料率など）は、ここに年度キーの定数テーブルとして置き、
 * 計算ロジックは `taxParametersFor(year)` で引いた値を注入されて使う。
 * 年度による if/switch 分岐を計算側に書いてはならない。
 * テーブルに無い年分を要求されたら、推測で補わず明示的に例外にする。
 */

/** 所得の上限と金額の段階（上限以下ならその金額。上限は小さい順に並べる）。 */
export interface IncomeTier {
  upTo: number;
  amount: number;
}

/** 段階表から、値が最初に収まる段階の金額を返す。 */
export function lookupTier(tiers: readonly IncomeTier[], value: number): number {
  for (const tier of tiers) {
    if (value <= tier.upTo) return tier.amount;
  }
  return 0;
}

/** 給与所得控除の段階（収入金額の上限ごとに、定額または 率＋調整額）。 */
export interface SalaryDeductionTier {
  upTo: number;
  /** 定額の控除額（率方式の段階では未設定） */
  amount?: number;
  /** 率方式の率（例: 0.3） */
  rate?: number;
  /** 率方式の調整額（例: 80,000 / -100,000） */
  adjust?: number;
}

/**
 * 別表第五（給与所得控除後の給与等の金額の表）で、定額控除帯の上端付近に
 * 置かれた固定額の段。収入金額が from 以上 upTo 未満なら給与所得は income。
 */
export interface SalaryIncomeFixedBand {
  from: number;
  upTo: number;
  income: number;
}

/** 1年分の税務パラメータ。 */
export interface YearTaxParameters {
  /** 基礎控除の段階表（合計所得金額 → 控除額）。 */
  basicDeductionTiers: readonly IncomeTier[];
  /**
   * 配偶者控除の所得要件（配偶者の合計所得の上限）。
   * 配偶者特別控除は、この額を超えたところから段階適用になる。
   */
  spouseIncomeLimit: number;
  /** 特定親族特別控除の段階表。その年分に制度が無い・未対応なら null（控除 0）。 */
  specialRelativeTiers: readonly IncomeTier[] | null;
  /** 特定親族特別控除の下限（この額以下は扶養控除の側）。 */
  specialRelativeLowerBound: number;
  /** 勤労学生控除の所得要件（本人の合計所得金額の上限。給与のみなら収入金額に換算可）。 */
  workingStudentLimit: number;
  /** ひとり親控除の額（No.1171）。 */
  singleParentDeduction: number;
  /** 寡婦控除の額（No.1170）。 */
  widowDeduction: number;
  /** ひとり親控除・寡婦控除の所得要件（本人の合計所得金額の上限）。 */
  singleParentWidowIncomeLimit: number;
  /**
   * 23歳未満の扶養親族がいる場合の一般生命保険料（新契約）の控除の上限。
   * 特例が無い年分は null（上限 40,000円の本則）。
   */
  lifeInsuranceGeneralYoungDependentCap: number | null;
  /** 給与所得控除の段階表（国税庁 No.1410 の速算表）。 */
  salaryDeductionTiers: readonly SalaryDeductionTier[];
  /** 別表第五で給与所得が 0 になる収入金額の境（この額未満は 0）。 */
  salaryIncomeZeroBelow: number;
  /** 別表第五の定額控除帯の上端付近の固定額の段（No.1410 注2 など）。 */
  salaryIncomeFixedBands: readonly SalaryIncomeFixedBand[];
  /**
   * 株式等に係る譲渡所得等の申告分離課税の所得税率（No.1463）。
   * 所得税15%＋住民税5%＝20.315% のうち、確定申告で計算するのは
   * 所得税分の 15%。復興特別所得税は基準所得税額への 2.1% として
   * 別途計算される（15% × 1.021 = 15.315%）。
   */
  stockSeparateTaxRate: number;
  /** 上場株式等の配当等の申告分離課税の所得税率（No.1330）。株式等と同じ 15%。 */
  listedDividendSeparateTaxRate: number;
  /** 定額減税（措法41条の3の3）の対象年分か。対象外の年分では入力があっても控除しない。 */
  flatReductionApplies: boolean;
  /**
   * 免税事業者からインボイス登録で課税事業者になった個人事業者の消費税の特例の率
   * （納付税額 = 売上税額 × 率）。令和8年分までは2割特例（0.2）、令和9・10年分は
   * 3割特例（0.3）。特例の無い年分は null。
   */
  smallBusinessSpecialRate: number | null;
  /** 住民税（個人住民税所得割）のパラメータ。住民税は翌年度に課税されるが、年分の表に寄せて持つ。 */
  resident: ResidentTaxParameters;
}

/** 住民税（個人住民税所得割）の年度パラメータ。金額はすべて住民税側の額。 */
export interface ResidentTaxParameters {
  /** 基礎控除の段階表（合計所得金額 → 控除額）。 */
  basicDeductionTiers: readonly IncomeTier[];
  /** 配偶者控除の額。[本人の合計所得金額 900万円以下, 950万円以下, 1,000万円以下] の順。 */
  spouseDeductionAmounts: {
    general: readonly [number, number, number];
    elderly: readonly [number, number, number];
  };
  /** 配偶者特別控除の段階表（配偶者の合計所得金額の上限 → 本人の所得帯ごとの控除額）。 */
  spouseSpecialTiers: readonly {
    upTo: number;
    amounts: readonly [number, number, number];
  }[];
  /** 扶養控除の区分ごとの額。 */
  dependentAmounts: {
    general: number;
    specific: number;
    elderly: number;
    elderlyCohabiting: number;
  };
  /** 障害者控除の区分ごとの額。 */
  disabilityAmounts: { general: number; special: number; specialCohabiting: number };
  /** 寡婦控除の額。 */
  widowDeduction: number;
  /** ひとり親控除の額。 */
  singleParentDeduction: number;
  /** 勤労学生控除の額。 */
  workingStudentDeduction: number;
  /** 勤労学生控除の所得要件（本人の合計所得金額の上限）。 */
  workingStudentLimit: number;
  /** 特定親族特別控除の段階表。その年分に制度が無い・未対応なら null（控除 0）。 */
  specialRelativeTiers: readonly IncomeTier[] | null;
  /** 住宅借入金等特別控除の住民税への移転の率（課税総所得金額等に対する率）。 */
  housingLoanTransferRate: number;
  /** 住宅借入金等特別控除の住民税への移転の上限額。 */
  housingLoanTransferCap: number;
}

const INF = Number.POSITIVE_INFINITY;

/** 給与所得控除の段階表（令和2〜6年分。最低保障額55万円）。 */
const salaryTiers2023To2024: readonly SalaryDeductionTier[] = [
  { upTo: 1_625_000, amount: 550_000 },
  { upTo: 1_800_000, rate: 0.4, adjust: -100_000 },
  { upTo: 3_600_000, rate: 0.3, adjust: 80_000 },
  { upTo: 6_600_000, rate: 0.2, adjust: 440_000 },
  { upTo: 8_500_000, rate: 0.1, adjust: 1_100_000 },
  { upTo: INF, amount: 1_950_000 },
];

/** 給与所得控除の段階表（令和7年分。最低保障額65万円）。 */
const salaryTiers2025: readonly SalaryDeductionTier[] = [
  { upTo: 1_900_000, amount: 650_000 },
  { upTo: 3_600_000, rate: 0.3, adjust: 80_000 },
  { upTo: 6_600_000, rate: 0.2, adjust: 440_000 },
  { upTo: 8_500_000, rate: 0.1, adjust: 1_100_000 },
  { upTo: INF, amount: 1_950_000 },
];

/** 給与所得控除の段階表（令和8・9年分。最低保障額74万円）。 */
const salaryTiers2026To2027: readonly SalaryDeductionTier[] = [
  { upTo: 2_200_000, amount: 740_000 },
  { upTo: 3_600_000, rate: 0.3, adjust: 80_000 },
  { upTo: 6_600_000, rate: 0.2, adjust: 440_000 },
  { upTo: 8_500_000, rate: 0.1, adjust: 1_100_000 },
  { upTo: INF, amount: 1_950_000 },
];

/** 別表第五（令和2〜6年分）の 1,619,000円以上1,625,000円未満の段。 */
const salaryFixedBands2023To2024: readonly SalaryIncomeFixedBand[] = [
  { from: 1_619_000, upTo: 1_620_000, income: 1_069_000 },
  { from: 1_620_000, upTo: 1_622_000, income: 1_070_000 },
  { from: 1_622_000, upTo: 1_624_000, income: 1_072_000 },
  { from: 1_624_000, upTo: 1_625_000, income: 1_074_000 },
];

/** 令和8・9年分の 2,191,000円以上2,200,000円未満の段（No.1410 注2）。 */
const salaryFixedBands2026To2027: readonly SalaryIncomeFixedBand[] = [
  { from: 2_191_000, upTo: 2_193_000, income: 1_451_000 },
  { from: 2_193_000, upTo: 2_196_000, income: 1_453_000 },
  { from: 2_196_000, upTo: 2_200_000, income: 1_456_000 },
];

/** 令和5・6年分の基礎控除（48万円、本則）。 */
const basicTiers2023To2024: readonly IncomeTier[] = [
  { upTo: 24_000_000, amount: 480_000 },
  { upTo: 24_500_000, amount: 320_000 },
  { upTo: 25_000_000, amount: 160_000 },
  { upTo: INF, amount: 0 },
];

/** 特定親族特別控除の段階表（令和7年分、No.1177）。 */
const specialRelativeTiers2025: readonly IncomeTier[] = [
  { upTo: 850_000, amount: 630_000 },
  { upTo: 900_000, amount: 610_000 },
  { upTo: 950_000, amount: 510_000 },
  { upTo: 1_000_000, amount: 410_000 },
  { upTo: 1_050_000, amount: 310_000 },
  { upTo: 1_100_000, amount: 210_000 },
  { upTo: 1_150_000, amount: 110_000 },
  { upTo: 1_200_000, amount: 60_000 },
  { upTo: 1_230_000, amount: 30_000 },
];

/**
 * 令和8・9年分の基礎控除（国税庁 No.1199、令和8年度税制改正）。
 * 令和8年分・9年分とも同額: 合計所得金額 489万円以下は 104万円、
 * 655万円以下は 67万円、2,350万円以下は 62万円、2,400万円以下は
 * 48万円、2,450万円以下は 32万円、2,500万円以下は 16万円。
 */
const basicTiers2026To2027: readonly IncomeTier[] = [
  { upTo: 4_890_000, amount: 1_040_000 },
  { upTo: 6_550_000, amount: 670_000 },
  { upTo: 23_500_000, amount: 620_000 },
  { upTo: 24_000_000, amount: 480_000 },
  { upTo: 24_500_000, amount: 320_000 },
  { upTo: 25_000_000, amount: 160_000 },
  { upTo: INF, amount: 0 },
];

/**
 * 特定親族特別控除の段階表（令和8・9年分）。
 * 控除額の段階は令和7年分と同額で、適用下限のみ 62万円に移行する
 * （下限は specialRelativeLowerBound 側で持つ）。
 */
const specialRelativeTiers2026To2027: readonly IncomeTier[] = specialRelativeTiers2025;

/** 住民税の基礎控除（合計所得金額 2,400万円以下 43万円、2,450万円以下 29万円、2,500万円以下 15万円）。 */
const residentBasicTiers: readonly IncomeTier[] = [
  { upTo: 24_000_000, amount: 430_000 },
  { upTo: 24_500_000, amount: 290_000 },
  { upTo: 25_000_000, amount: 150_000 },
  { upTo: INF, amount: 0 },
];

/**
 * 住民税の配偶者特別控除の段階表。配偶者の合計所得金額 95万円以下と
 * 100万円以下の帯は 33万円・22万円・11万円（本人の所得帯ごと）で、
 * それを超える帯は所得税と同額。
 */
const residentSpouseSpecialTiers: ResidentTaxParameters["spouseSpecialTiers"] = [
  { upTo: 950_000, amounts: [330_000, 220_000, 110_000] },
  { upTo: 1_000_000, amounts: [330_000, 220_000, 110_000] },
  { upTo: 1_050_000, amounts: [310_000, 210_000, 110_000] },
  { upTo: 1_100_000, amounts: [260_000, 180_000, 90_000] },
  { upTo: 1_150_000, amounts: [210_000, 140_000, 70_000] },
  { upTo: 1_200_000, amounts: [160_000, 110_000, 60_000] },
  { upTo: 1_250_000, amounts: [110_000, 80_000, 40_000] },
  { upTo: 1_300_000, amounts: [60_000, 40_000, 20_000] },
  { upTo: 1_330_000, amounts: [30_000, 20_000, 10_000] },
];

/**
 * 住民税の特定親族特別控除の段階表（令和8年度課税分以降 = 令和7年分の所得から）。
 * 所得税の段階表と同じ上限額にキーし、特定親族の合計所得金額 95万円以下は
 * 一律 45万円、それを超える帯は 41万円・31万円・21万円・11万円・6万円・3万円。
 */
const residentSpecialRelativeTiers: readonly IncomeTier[] = [
  { upTo: 850_000, amount: 450_000 },
  { upTo: 900_000, amount: 450_000 },
  { upTo: 950_000, amount: 450_000 },
  { upTo: 1_000_000, amount: 410_000 },
  { upTo: 1_050_000, amount: 310_000 },
  { upTo: 1_100_000, amount: 210_000 },
  { upTo: 1_150_000, amount: 110_000 },
  { upTo: 1_200_000, amount: 60_000 },
  { upTo: 1_230_000, amount: 30_000 },
];

/** 住民税パラメータのうち年度で変わらない部分（特定親族特別控除の有無だけが年度で変わる）。 */
const residentCommon: Omit<ResidentTaxParameters, "specialRelativeTiers"> = {
  basicDeductionTiers: residentBasicTiers,
  spouseDeductionAmounts: {
    general: [330_000, 220_000, 110_000],
    elderly: [380_000, 260_000, 130_000],
  },
  spouseSpecialTiers: residentSpouseSpecialTiers,
  dependentAmounts: {
    general: 330_000,
    specific: 450_000,
    elderly: 380_000,
    elderlyCohabiting: 450_000,
  },
  disabilityAmounts: { general: 260_000, special: 300_000, specialCohabiting: 530_000 },
  widowDeduction: 260_000,
  singleParentDeduction: 300_000,
  workingStudentDeduction: 260_000,
  workingStudentLimit: 750_000,
  housingLoanTransferRate: 0.07,
  housingLoanTransferCap: 136_500,
};

/** 年度ごとの税務パラメータ。新しい年分は行を追加して対応する。 */
export const taxParametersByYear: Readonly<Record<number, YearTaxParameters>> = {
  2023: {
    basicDeductionTiers: basicTiers2023To2024,
    spouseIncomeLimit: 480_000,
    specialRelativeTiers: null,
    specialRelativeLowerBound: 480_000,
    workingStudentLimit: 750_000,
    singleParentDeduction: 350_000,
    widowDeduction: 270_000,
    singleParentWidowIncomeLimit: 5_000_000,
    lifeInsuranceGeneralYoungDependentCap: null,
    salaryDeductionTiers: salaryTiers2023To2024,
    salaryIncomeZeroBelow: 551_000,
    salaryIncomeFixedBands: salaryFixedBands2023To2024,
    stockSeparateTaxRate: 0.15,
    listedDividendSeparateTaxRate: 0.15,
    flatReductionApplies: false,
    smallBusinessSpecialRate: 0.2,
    resident: { ...residentCommon, specialRelativeTiers: null },
  },
  2024: {
    basicDeductionTiers: basicTiers2023To2024,
    spouseIncomeLimit: 480_000,
    specialRelativeTiers: null,
    specialRelativeLowerBound: 480_000,
    workingStudentLimit: 750_000,
    singleParentDeduction: 350_000,
    widowDeduction: 270_000,
    singleParentWidowIncomeLimit: 5_000_000,
    lifeInsuranceGeneralYoungDependentCap: null,
    salaryDeductionTiers: salaryTiers2023To2024,
    salaryIncomeZeroBelow: 551_000,
    salaryIncomeFixedBands: salaryFixedBands2023To2024,
    stockSeparateTaxRate: 0.15,
    listedDividendSeparateTaxRate: 0.15,
    flatReductionApplies: true,
    smallBusinessSpecialRate: 0.2,
    resident: { ...residentCommon, specialRelativeTiers: null },
  },
  2025: {
    // 本則58万円＋令和7・8年分限りの上乗せ特例（措法41条の16の2）
    basicDeductionTiers: [
      { upTo: 1_320_000, amount: 950_000 },
      { upTo: 3_360_000, amount: 880_000 },
      { upTo: 4_890_000, amount: 680_000 },
      { upTo: 6_550_000, amount: 630_000 },
      { upTo: 23_500_000, amount: 580_000 },
      { upTo: 24_000_000, amount: 480_000 },
      { upTo: 24_500_000, amount: 320_000 },
      { upTo: 25_000_000, amount: 160_000 },
      { upTo: INF, amount: 0 },
    ],
    spouseIncomeLimit: 580_000,
    specialRelativeTiers: specialRelativeTiers2025,
    specialRelativeLowerBound: 580_000,
    workingStudentLimit: 850_000,
    singleParentDeduction: 350_000,
    widowDeduction: 270_000,
    singleParentWidowIncomeLimit: 5_000_000,
    lifeInsuranceGeneralYoungDependentCap: null,
    salaryDeductionTiers: salaryTiers2025,
    salaryIncomeZeroBelow: 651_000,
    salaryIncomeFixedBands: [],
    stockSeparateTaxRate: 0.15,
    listedDividendSeparateTaxRate: 0.15,
    flatReductionApplies: false,
    smallBusinessSpecialRate: 0.2,
    resident: { ...residentCommon, specialRelativeTiers: residentSpecialRelativeTiers },
  },
  2026: {
    // 令和8年度税制改正後の本則（No.1199）。令和9年分と同額
    basicDeductionTiers: basicTiers2026To2027,
    // 配偶者控除の所得要件は令和8年分から 62万円以下
    spouseIncomeLimit: 620_000,
    specialRelativeTiers: specialRelativeTiers2026To2027,
    specialRelativeLowerBound: 620_000,
    workingStudentLimit: 890_000,
    singleParentDeduction: 350_000,
    widowDeduction: 270_000,
    singleParentWidowIncomeLimit: 5_000_000,
    lifeInsuranceGeneralYoungDependentCap: 60_000,
    salaryDeductionTiers: salaryTiers2026To2027,
    salaryIncomeZeroBelow: 741_000,
    salaryIncomeFixedBands: salaryFixedBands2026To2027,
    stockSeparateTaxRate: 0.15,
    listedDividendSeparateTaxRate: 0.15,
    flatReductionApplies: false,
    smallBusinessSpecialRate: 0.2,
    resident: { ...residentCommon, specialRelativeTiers: residentSpecialRelativeTiers },
  },
  2027: {
    // 令和9年分も令和8年分と同額（No.1199）
    basicDeductionTiers: basicTiers2026To2027,
    spouseIncomeLimit: 620_000,
    specialRelativeTiers: specialRelativeTiers2026To2027,
    specialRelativeLowerBound: 620_000,
    workingStudentLimit: 890_000,
    singleParentDeduction: 380_000,
    widowDeduction: 270_000,
    singleParentWidowIncomeLimit: 5_000_000,
    lifeInsuranceGeneralYoungDependentCap: 60_000,
    salaryDeductionTiers: salaryTiers2026To2027,
    salaryIncomeZeroBelow: 741_000,
    salaryIncomeFixedBands: salaryFixedBands2026To2027,
    stockSeparateTaxRate: 0.15,
    listedDividendSeparateTaxRate: 0.15,
    flatReductionApplies: false,
    smallBusinessSpecialRate: 0.3,
    resident: { ...residentCommon, specialRelativeTiers: residentSpecialRelativeTiers },
  },
};

/**
 * 年度の税務パラメータを引く（ParameterProvider）。
 * テーブルに無い年分は推測で補わず例外にする。
 */
export function taxParametersFor(year: number): YearTaxParameters {
  const params = taxParametersByYear[year];
  if (!params) {
    throw new Error(
      `${year}年分の税務パラメータは未定義です（対応年分: ${Object.keys(taxParametersByYear).join(", ")}）`,
    );
  }
  return params;
}
