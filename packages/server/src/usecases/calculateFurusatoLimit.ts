/**
 * calculateFurusatoLimit.ts — ふるさと納税の控除上限額ユースケース（usecases）。
 * DB不要・ステートレス。計算は @etax/shared の computeFurusatoLimit が行う
 * （所得税・住民税の実計算を寄付額ごとに回すシミュレーション方式）。
 */
import {
  ResidentTaxResult,
  comprehensiveTotalIncome,
  computeExpandedIncomes,
  computeFurusatoLimit,
  normalizeExpandedIncomeInput,
  resolveTaxCreditInputs,
} from "@etax/shared";
import { createRoute, RouteHandler } from "@hono/zod-openapi";
import {
  CalculateFurusatoLimitRequestSchema,
  CalculateFurusatoLimitResponse,
  CalculateFurusatoLimitResponseSchema,
  ResidentTaxResultResponse,
} from "../schemas/calc";
import { ErrorSchema } from "../schemas/common";

export const calculateFurusatoLimitRoute = createRoute({
  method: "post",
  path: "/api/calc/furusato-limit",
  operationId: "calculateFurusatoLimit",
  tags: ["Calc"],
  summary: "ふるさと納税の控除上限額の計算（所得税・住民税の実計算、DB不要）",
  request: {
    body: {
      required: true,
      content: { "application/json": { schema: CalculateFurusatoLimitRequestSchema } },
    },
  },
  responses: {
    200: {
      content: { "application/json": { schema: CalculateFurusatoLimitResponseSchema } },
      description: "ふるさと納税の控除上限額の計算結果",
    },
    400: {
      content: { "application/json": { schema: ErrorSchema } },
      description: "JSONボディが不正",
    },
  },
});

/** 住民税の計算結果を応答形式（snake_case）へ変換する。 */
export function residentTaxToResponse(result: ResidentTaxResult): ResidentTaxResultResponse {
  return {
    year: result.year,
    deductions: result.deductions,
    deductions_total: result.deductionsTotal,
    taxable_income: result.taxableIncome,
    taxable_separate_stocks: result.taxableSeparateStocks,
    taxable_separate_dividends: result.taxableSeparateDividends,
    income_levy_before_credits: result.incomeLevyBeforeCredits,
    personal_deduction_difference_total: result.personalDeductionDifferenceTotal,
    adjustment_credit: result.adjustmentCredit,
    dividend_credit: result.dividendCredit,
    donation_basic_credit: result.donationBasicCredit,
    donation_special_credit: result.donationSpecialCredit,
    donation_special_rate: result.donationSpecialRate,
    donation_special_cap: result.donationSpecialCap,
    housing_loan_credit: result.housingLoanCredit,
    income_levy: result.incomeLevy,
  };
}

export const calculateFurusatoLimitHandler: RouteHandler<typeof calculateFurusatoLimitRoute> = (
  c,
) => {
  const body = c.req.valid("json");
  // 拡張所得（配当・一時・株式等譲渡）がある場合は、所得税の計算と同じ配線で
  // 合計所得金額・配当控除の対象額・申告分離課税を解決してから上限を求める
  const expanded = body.expandedIncome
    ? computeExpandedIncomes(normalizeExpandedIncomeInput(body.expandedIncome))
    : undefined;
  const totalIncome = comprehensiveTotalIncome(
    body.totalIncome + (expanded ? Math.max(expanded.dividend.comprehensiveIncome, 0) : 0),
    expanded?.temp.amount ?? 0,
  );
  const result = computeFurusatoLimit({
    year: body.year,
    totalIncome,
    deductions: body.deductions,
    taxCredits: expanded ? resolveTaxCreditInputs(body.taxCredits, expanded) : body.taxCredits,
    separateTaxation: expanded
      ? {
          stockIncome: expanded.separateStockIncome,
          dividendIncome: expanded.separateDividendIncome,
        }
      : undefined,
    furusatoDonated: body.furusato_donated ?? 0,
  });
  const response: CalculateFurusatoLimitResponse = {
    year: result.year,
    limit: result.limit,
    furusato_donated: result.furusatoDonated,
    remaining: result.remaining,
    other_donations: result.otherDonations,
    income_tax_saving: result.breakdown.incomeTaxSaving,
    resident_basic_credit: result.breakdown.residentBasicCredit,
    resident_special_credit: result.breakdown.residentSpecialCredit,
    resident_special_rate: result.breakdown.residentSpecialRate,
    self_burden: result.breakdown.selfBurden,
    resident_tax: residentTaxToResponse(result.residentTaxAtLimit),
  };
  return c.json(response, 200);
};
