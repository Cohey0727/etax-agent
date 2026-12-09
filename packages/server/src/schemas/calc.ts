/**
 * calc.ts — 計算系エンドポイント（集計・消費税・修正申告の差分）のスキーマ（schemas）。
 *
 * リクエストの transactions / year は寛容に受ける
 * （正規化は @etax/shared の normalizeTransactions が担い、year は
 * 数値のときだけ採用する）。そのため該当フィールドは z.unknown() とし、
 * 検証で弾くのは「JSONオブジェクトでないボディ」だけに留める。
 */
import { businessKinds } from "@etax/shared";
import { z } from "@hono/zod-openapi";
import { TaxYearSchema } from "./common";

// ---------------------------------------------------------------------------
// 集計（aggregate）
// ---------------------------------------------------------------------------

export const CalculateAggregateRequestSchema = z
  .object({
    transactions: z.unknown().optional(),
    year: z.unknown().optional(),
  })
  .openapi("CalculateAggregateRequest");

export type CalculateAggregateRequest = z.infer<typeof CalculateAggregateRequestSchema>;

export const CalculateAggregateResponseSchema = z
  .object({
    year: z.number().nullable(),
    count: z.number(),
    business_revenue: z.number(),
    business_expenses: z.number(),
    business_income: z.number(),
    real_estate_revenue: z.number(),
    real_estate_expenses: z.number(),
    real_estate_income: z.number(),
    other_revenue: z.number(),
    other_expenses: z.number(),
    blue_deduction_real_estate: z.number(),
    blue_deduction_business: z.number(),
    blue_deduction_total: z.number(),
    business_income_after_blue: z.number(),
    real_estate_income_after_blue: z.number(),
    category_totals: z.record(z.string(), z.number()),
  })
  .openapi("CalculateAggregateResponse");

export type CalculateAggregateResponse = z.infer<typeof CalculateAggregateResponseSchema>;

// ---------------------------------------------------------------------------
// 消費税（consumption）
// ---------------------------------------------------------------------------

export const CalculateConsumptionRequestSchema = z
  .object({
    transactions: z.unknown().optional(),
    /** 対象年。小規模事業者の特例の率は年分で決まり、省略時は特例を計算しない */
    year: z.unknown().optional(),
    /** 簡易課税の事業区分（既定: services＝第5種） */
    business_kind: z.enum(businessKinds).optional(),
  })
  .openapi("CalculateConsumptionRequest");

export type CalculateConsumptionRequest = z.infer<typeof CalculateConsumptionRequestSchema>;

export const ConsumptionTaxResultSchema = z
  .object({
    /** standard（本則）・simplified（簡易課税）・special20（小規模事業者の特例。率は detail.special_rate） */
    method: z.enum(["standard", "simplified", "special20"]),
    /** 課税売上（税込） */
    taxableSalesIncl: z.number(),
    /** 非課税売上（税込）— 住宅家賃 */
    nontaxableSalesIncl: z.number(),
    /** 売上税額（国税分 = 課税標準額 × 7.8%・軽減 6.24%） */
    outputTax: z.number(),
    /** 控除する仕入税額（国税分。本則は経費からの概算を課税売上割合で按分、簡易課税・特例はみなしの額） */
    inputTax: z.number(),
    /** 納付税額のうち国税（100円未満切捨て。マイナスは控除不足還付税額） */
    nationalPayable: z.number(),
    /** 納付税額のうち地方消費税（国税 × 22/78、100円未満切捨て） */
    localPayable: z.number(),
    /** 納付税額（国税＋地方消費税） */
    payable: z.number(),
    detail: z.record(z.string(), z.unknown()),
  })
  .openapi("ConsumptionTaxResult");

export type ConsumptionTaxResultResponse = z.infer<typeof ConsumptionTaxResultSchema>;

export const CalculateConsumptionResponseSchema = z
  .object({
    year: z.number().nullable(),
    count: z.number(),
    taxable_sales_incl: z.number(),
    nontaxable_sales_incl: z.number(),
    /** 経費から概算した仕入税額（国税分、課税売上割合による按分の前） */
    estimated_input_tax: z.number(),
    /** 小規模事業者の特例の率（2割特例 0.2・3割特例 0.3）。特例の無い年分は null で、results に特例を含めない */
    small_business_special_rate: z.number().nullable(),
    results: z.array(ConsumptionTaxResultSchema),
    note: z.string(),
  })
  .openapi("CalculateConsumptionResponse");

export type CalculateConsumptionResponse = z.infer<typeof CalculateConsumptionResponseSchema>;

// ---------------------------------------------------------------------------
// 修正申告の差分（amend）
// ---------------------------------------------------------------------------

export const CalculateAmendmentRequestSchema = z
  .object({
    original: z.record(z.string(), z.unknown()),
    corrected: z.record(z.string(), z.unknown()),
    year: z.unknown().optional(),
  })
  .openapi("CalculateAmendmentRequest");

export type CalculateAmendmentRequest = z.infer<typeof CalculateAmendmentRequestSchema>;

export const FieldDiffSchema = z
  .object({
    original: z.unknown(),
    corrected: z.unknown(),
    diff: z.number().nullable(),
  })
  .openapi("FieldDiff");

export const CalculateAmendmentResponseSchema = z
  .object({
    year: z.number(),
    field_diffs: z.record(z.string(), FieldDiffSchema),
    tax_delta: z.number().nullable(),
  })
  .openapi("CalculateAmendmentResponse");

export type CalculateAmendmentResponse = z.infer<typeof CalculateAmendmentResponseSchema>;

// ---------------------------------------------------------------------------
// 所得税額（income-tax）: 所得控除・税額控除 → 確定税額
// ---------------------------------------------------------------------------

export const LifeInsurancePremiumsSchema = z
  .object({
    newGeneral: z.number(),
    newCareMedical: z.number(),
    newPension: z.number(),
    oldGeneral: z.number(),
    oldPension: z.number(),
  })
  .openapi("LifeInsurancePremiums");

export const EarthquakeInsurancePremiumsSchema = z
  .object({
    earthquake: z.number(),
    oldLongTerm: z.number(),
  })
  .openapi("EarthquakeInsurancePremiums");

export const CasualtyLossInputSchema = z
  .object({
    damageAmount: z.number(),
    disasterRelatedExpenses: z.number(),
    otherRelatedExpenses: z.number(),
    compensation: z.number(),
  })
  .openapi("CasualtyLossInput");

export const DeductionInputsSchema = z
  .object({
    socialInsurancePaid: z.number(),
    smallBusinessMutualAidPaid: z.number(),
    lifeInsurance: LifeInsurancePremiumsSchema,
    earthquakeInsurance: EarthquakeInsurancePremiumsSchema,
    medicalExpensesPaid: z.number(),
    medicalReimbursement: z.number(),
    donationsTotal: z.number(),
    casualtyLoss: z.union([CasualtyLossInputSchema, z.null()]),
    spouseCategory: z.enum(["none", "general", "elderly"]),
    spouseTotalIncome: z.number().nullable(),
    dependents: z.object({
      general: z.number(),
      specific: z.number(),
      elderly: z.number(),
      elderlyCohabiting: z.number(),
    }),
    disability: z.object({
      general: z.number(),
      special: z.number(),
      specialCohabiting: z.number(),
    }),
    isWidow: z.boolean(),
    isSingleParent: z.boolean(),
    isWorkingStudent: z.boolean(),
    specialRelativeTotalIncome: z.number().nullable(),
    // 生命保険料控除の特例（23歳未満の扶養親族がいる年分の上限）の判定。未指定は false
    hasDependentUnder23: z.boolean().optional(),
  })
  .openapi("DeductionInputs");

export const TaxCreditInputsSchema = z
  .object({
    housingLoanBalance: z.number(),
    housingLoanLimit: z.number(),
    housingLoanRate: z.number(),
    dividendCorporate: z.number(),
    dividendTrust: z.number(),
    politicalDonations: z.number(),
    certifiedNpoDonations: z.number(),
    seismicRetrofitStandardCost: z.number(),
    seismicRetrofitOtherCost: z.number(),
    foreignTaxPaid: z.number(),
    foreignIncome: z.number(),
    flatReduction: z.number(),
  })
  .openapi("TaxCreditInputs");

/** 一時所得の入力 */
export const TempIncomeInputSchema = z
  .object({
    revenue: z.number(),
    expenses: z.number(),
  })
  .openapi("TempIncomeInput");

/** 配当所得の入力。listedMode は上場配当等全体の課税方式。 */
export const DividendIncomeInputSchema = z
  .object({
    listedRevenue: z.number(),
    listedTrustRevenue: z.number(),
    listedWithholding: z.number(),
    listedMode: z.enum(["comprehensive", "separate", "none"]),
    generalRevenue: z.number(),
    generalTrustRevenue: z.number(),
    generalWithholding: z.number(),
    interestExpense: z.number(),
  })
  .openapi("DividendIncomeInput");

/** 株式等譲渡の区分（一般／上場）入力 */
export const StockTransferCategoryInputSchema = z
  .object({
    revenue: z.number(),
    otherRevenue: z.number(),
    acquisitionCost: z.number(),
    transferFees: z.number(),
    otherExpenses: z.number(),
  })
  .openapi("StockTransferCategoryInput");

/** 特定口座（源泉徴収口座）の明細行 */
export const SpecialAccountInputSchema = z
  .object({
    brokerName: z.string(),
    branchName: z.string(),
    withholdingAccount: z.boolean(),
    revenue: z.number(),
    cost: z.number(),
    withholding: z.number(),
  })
  .openapi("SpecialAccountInput");

/** 株式等譲渡の入力 */
export const StockTransferInputSchema = z
  .object({
    general: StockTransferCategoryInputSchema,
    listed: StockTransferCategoryInputSchema,
    listedWithholding: z.number(),
    specialAccounts: z.array(SpecialAccountInputSchema),
  })
  .openapi("StockTransferInput");

/** 拡張所得の入力（配当・一時・株式等譲渡） */
export const ExpandedIncomeInputSchema = z
  .object({
    temp: TempIncomeInputSchema,
    dividend: DividendIncomeInputSchema,
    stocks: StockTransferInputSchema,
  })
  .openapi("ExpandedIncomeInput");

/** 農業所得の入力（内部形式・camelCase） */
export const AgricultureInputSchema = z
  .object({
    farmName: z.string(),
    salesAmount: z.number(),
    householdConsumption: z.number(),
    miscRevenue: z.number(),
    produceOpeningInventory: z.number(),
    produceClosingInventory: z.number(),
    otherOpeningInventory: z.number(),
    otherClosingInventory: z.number(),
    expenseTotals: z.record(z.string(), z.number()),
    familyWorkerSalary: z.number(),
    familyWorkerDeduction: z.number(),
    badDebtProvisionIn: z.number(),
    badDebtProvisionBack: z.number(),
    cultivationCostDeduction: z.number(),
    beefCattleExemptionAmount: z.number(),
  })
  .openapi("AgricultureInput");

export const CalculateIncomeTaxRequestSchema = z
  .object({
    year: TaxYearSchema,
    totalIncome: z.number(),
    deductions: DeductionInputsSchema,
    taxCredits: TaxCreditInputsSchema,
    /** 配当・一時・株式等譲渡の入力（任意）。totalIncome は拡張分を含まない総合課税分の所得として渡す */
    expandedIncome: ExpandedIncomeInputSchema.optional(),
    /**
     * 農業所得の入力（任意）。決算書の計算内訳を応答に含めるために使う。
     * 農業所得（青色申告特別控除後）は事業所得の一部として totalIncome に
     * 含めて渡すこと（配分計算は申告数値の計算＝computeCorrectedFigures 側）。
     */
    agriculture: AgricultureInputSchema.optional(),
  })
  .openapi("CalculateIncomeTaxRequest");

export type CalculateIncomeTaxRequest = z.infer<typeof CalculateIncomeTaxRequestSchema>;

export const IncomeDeductionBreakdownSchema = z
  .object({
    casualtyLoss: z.number(),
    medical: z.number(),
    socialInsurance: z.number(),
    smallBusinessMutualAid: z.number(),
    lifeInsurance: z.number(),
    earthquakeInsurance: z.number(),
    donations: z.number(),
    disability: z.number(),
    widow: z.number(),
    singleParent: z.number(),
    workingStudent: z.number(),
    spouse: z.number(),
    spouseSpecial: z.number(),
    dependents: z.number(),
    specialRelative: z.number(),
    basic: z.number(),
    total: z.number(),
  })
  .openapi("IncomeDeductionBreakdown");

export const TaxCreditBreakdownSchema = z
  .object({
    housingLoan: z.number(),
    flatReduction: z.number(),
    dividend: z.number(),
    politicalDonations: z.number(),
    certifiedNpoDonations: z.number(),
    seismicRetrofit: z.number(),
    foreignTax: z.number(),
    total: z.number(),
  })
  .openapi("TaxCreditBreakdown");

export const TempIncomeBreakdownSchema = z
  .object({
    revenue: z.number(),
    expenses: z.number(),
    specialDeduction: z.number(),
    amount: z.number(),
    includedAmount: z.number(),
  })
  .openapi("TempIncomeBreakdown");

export const DividendIncomeBreakdownSchema = z
  .object({
    listedMode: z.enum(["comprehensive", "separate", "none"]),
    comprehensiveRevenue: z.number(),
    separateRevenue: z.number(),
    interestComprehensive: z.number(),
    interestSeparate: z.number(),
    comprehensiveIncome: z.number(),
    separateIncome: z.number(),
    creditCorporate: z.number(),
    creditTrust: z.number(),
    withholding: z.number(),
  })
  .openapi("DividendIncomeBreakdown");

export const StockTransferCategoryBreakdownSchema = z
  .object({
    revenue: z.number(),
    otherRevenue: z.number(),
    acquisitionCost: z.number(),
    transferFees: z.number(),
    otherExpenses: z.number(),
    revenueTotal: z.number(),
    costTotal: z.number(),
    income: z.number(),
  })
  .openapi("StockTransferCategoryBreakdown");

export const StockTransferBreakdownSchema = z
  .object({
    general: StockTransferCategoryBreakdownSchema,
    listed: StockTransferCategoryBreakdownSchema,
    specialAccountsTotal: z.object({
      revenue: z.number(),
      cost: z.number(),
      withholding: z.number(),
      count: z.number(),
    }),
    withholding: z.number(),
  })
  .openapi("StockTransferBreakdown");

export const ExpandedIncomeBreakdownSchema = z
  .object({
    temp: TempIncomeBreakdownSchema,
    dividend: DividendIncomeBreakdownSchema,
    stocks: StockTransferBreakdownSchema,
    dividendDeclared: z.boolean(),
    comprehensiveAddition: z.number(),
    separateStockIncome: z.number(),
    separateDividendIncome: z.number(),
    separateIncomeTotal: z.number(),
    withholding: z.number(),
    listedLossOffsetToDividend: z.number(),
    unabsorbedListedLoss: z.number(),
    hasSeparateTaxation: z.boolean(),
    hasStockTransfer: z.boolean(),
  })
  .openapi("ExpandedIncomeBreakdown");

/** 農業所得の科目別金額行 */
export const AgricultureExpenseRowSchema = z
  .object({
    category: z.string(),
    amount: z.number(),
  })
  .openapi("AgricultureExpenseRow");

/** 農業所得の決算書計算内訳 */
export const AgricultureStatementSchema = z
  .object({
    farmName: z.string(),
    salesAmount: z.number(),
    householdConsumption: z.number(),
    miscRevenue: z.number(),
    revenueSubtotal: z.number(),
    produceOpeningInventory: z.number(),
    produceClosingInventory: z.number(),
    revenueTotal: z.number(),
    expenseTotals: z.record(z.string(), z.number()),
    blueExpenseRows: z.array(AgricultureExpenseRowSchema),
    blueExtraExpenses: z.array(AgricultureExpenseRowSchema),
    blueMiscExpense: z.number(),
    expensesSubtotal: z.number(),
    whiteTopExpenseRows: z.array(AgricultureExpenseRowSchema),
    whiteOtherExpenseRows: z.array(AgricultureExpenseRowSchema),
    whiteExtraExpenses: z.array(AgricultureExpenseRowSchema),
    whiteMiscExpense: z.number(),
    whiteOtherExpensesSubtotal: z.number(),
    otherOpeningInventory: z.number(),
    otherClosingInventory: z.number(),
    cultivationCostDeduction: z.number(),
    expensesTotal: z.number(),
    balanceAmount: z.number(),
    badDebtProvisionBack: z.number(),
    provisionBackTotal: z.number(),
    familyWorkerSalary: z.number(),
    badDebtProvisionIn: z.number(),
    provisionInTotal: z.number(),
    familyWorkerDeduction: z.number(),
    beefCattleExemptionAmount: z.number(),
  })
  .openapi("AgricultureStatement");

export const CalculateIncomeTaxResponseSchema = z
  .object({
    year: z.number(),
    total_income: z.number(),
    /** 合計所得金額（総合課税分＋申告分離分） */
    grand_total_income: z.number(),
    deductions: IncomeDeductionBreakdownSchema,
    deductions_total: z.number(),
    taxable_income: z.number(),
    /** 課税株式等譲渡所得金額（申告分離） */
    taxable_separate_stocks: z.number(),
    /** 課税上場株式等の配当等の金額（申告分離） */
    taxable_separate_dividends: z.number(),
    income_tax_base: z.number(),
    /** 所得税額のうち総合課税分 */
    income_tax_comprehensive: z.number(),
    /** 所得税額のうち株式等譲渡の申告分離分 */
    income_tax_separate_stocks: z.number(),
    /** 所得税額のうち上場配当の申告分離分 */
    income_tax_separate_dividends: z.number(),
    /** 所得税額のうち申告分離分の合計 */
    income_tax_separate_total: z.number(),
    /** 拡張所得の計算内訳（入力がない場合は null） */
    expanded_income: z.union([ExpandedIncomeBreakdownSchema, z.null()]),
    /** 農業所得の決算書計算内訳（入力がない場合は null） */
    agriculture: z.union([AgricultureStatementSchema, z.null()]),
    tax_credits: TaxCreditBreakdownSchema,
    tax_credits_total: z.number(),
    reconstruction_tax: z.number(),
    final_tax: z.number(),
  })
  .openapi("CalculateIncomeTaxResponse");

export type CalculateIncomeTaxResponse = z.infer<typeof CalculateIncomeTaxResponseSchema>;

// ---------------------------------------------------------------------------
// ふるさと納税の控除上限額（furusato-limit）
// ---------------------------------------------------------------------------

export const ResidentDeductionBreakdownSchema = z
  .object({
    casualtyLoss: z.number(),
    medical: z.number(),
    socialInsurance: z.number(),
    smallBusinessMutualAid: z.number(),
    lifeInsurance: z.number(),
    earthquakeInsurance: z.number(),
    disability: z.number(),
    widow: z.number(),
    singleParent: z.number(),
    workingStudent: z.number(),
    spouse: z.number(),
    spouseSpecial: z.number(),
    dependents: z.number(),
    specialRelative: z.number(),
    basic: z.number(),
    total: z.number(),
  })
  .openapi("ResidentDeductionBreakdown");

export const ResidentTaxResultSchema = z
  .object({
    year: z.number(),
    deductions: ResidentDeductionBreakdownSchema,
    deductions_total: z.number(),
    taxable_income: z.number(),
    taxable_separate_stocks: z.number(),
    taxable_separate_dividends: z.number(),
    income_levy_before_credits: z.number(),
    personal_deduction_difference_total: z.number(),
    adjustment_credit: z.number(),
    dividend_credit: z.number(),
    donation_basic_credit: z.number(),
    donation_special_credit: z.number(),
    donation_special_rate: z.number(),
    donation_special_cap: z.number(),
    housing_loan_credit: z.number(),
    income_levy: z.number(),
  })
  .openapi("ResidentTaxResult");

export type ResidentTaxResultResponse = z.infer<typeof ResidentTaxResultSchema>;

export const CalculateFurusatoLimitRequestSchema = z
  .object({
    year: TaxYearSchema,
    totalIncome: z.number(),
    deductions: DeductionInputsSchema,
    taxCredits: TaxCreditInputsSchema,
    /** 配当・一時・株式等譲渡の入力（任意）。totalIncome は拡張分を含まない総合課税分の所得として渡す */
    expandedIncome: ExpandedIncomeInputSchema.optional(),
    /**
     * 寄附済みのふるさと納税額（deductions.donationsTotal に含まれている額）。
     * 省略時は 0（寄附済みなし）。残りの寄付枠 = 上限額 − この額。
     */
    furusato_donated: z.number().optional(),
  })
  .openapi("CalculateFurusatoLimitRequest");

export type CalculateFurusatoLimitRequest = z.infer<typeof CalculateFurusatoLimitRequestSchema>;

export const CalculateFurusatoLimitResponseSchema = z
  .object({
    year: z.number(),
    /** 自己負担が 2,000円に収まるふるさと納税額の上限（その年の寄付額の合計） */
    limit: z.number(),
    /** 寄附済みのふるさと納税額 */
    furusato_donated: z.number(),
    /** 残りの寄付枠（limit − furusato_donated、0未満は 0） */
    remaining: z.number(),
    /** ふるさと納税以外の寄附金 */
    other_donations: z.number(),
    /** 上限額まで寄付した場合の所得税の軽減額（復興特別所得税を含む） */
    income_tax_saving: z.number(),
    /** 上限額まで寄付した場合の住民税・寄附金税額控除の基本分の増分 */
    resident_basic_credit: z.number(),
    /** 上限額まで寄付した場合の住民税・寄附金税額控除の特例分 */
    resident_special_credit: z.number(),
    /** 特例分の率（（寄附金額 − 2,000円）に掛ける率） */
    resident_special_rate: z.number(),
    /** 上限額まで寄付したときの自己負担額 */
    self_burden: z.number(),
    /** 上限額まで寄付した場合の住民税（所得割）の内訳 */
    resident_tax: ResidentTaxResultSchema,
  })
  .openapi("CalculateFurusatoLimitResponse");

export type CalculateFurusatoLimitResponse = z.infer<typeof CalculateFurusatoLimitResponseSchema>;
