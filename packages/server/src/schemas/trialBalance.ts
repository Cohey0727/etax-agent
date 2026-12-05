/**
 * trialBalance.ts — 試算表レポートのスキーマ（schemas）。
 *
 * 取引は calc 系と同じくクライアント所有の全年度分を寛容に受け
 * （正規化は @etax/shared の normalizeTransactions が担う）、対象年への
 * 絞り込みはサーバー側で行う（DB不要・ステートレス）。filing_type と
 * agriculture は申告画面の保存済みの入力と揃えるための任意指定で、
 * 青色申告特別控除の配分に使う。
 */
import { z } from "@hono/zod-openapi";
import { AgricultureWireSchema, BalanceSheetInputSchema } from "./etax";

export const CalculateTrialBalanceRequestSchema = z
  .object({
    transactions: z.unknown().optional(),
    /** 対象年。小数は切り捨てて使う。 */
    year: z.number().min(1),
    filing_type: z.enum(["blue65", "blue55", "blue10", "white"]).optional(),
    real_estate_business_scale: z.boolean().optional(),
    balance_sheet: BalanceSheetInputSchema.optional(),
    /** 当年の農業所得の入力。青色申告特別控除の配分を決算書と同じにする */
    agriculture: AgricultureWireSchema.optional(),
  })
  .openapi("CalculateTrialBalanceRequest");

export const TrialBalanceLineSchema = z
  .object({
    category: z.string(),
    categories: z.array(z.string()),
    amount: z.number(),
  })
  .openapi("TrialBalanceLine");

export const TrialBalancePlSchema = z
  .object({
    revenue_lines: z.array(TrialBalanceLineSchema),
    revenue: z.number(),
    purchases: z.number(),
    expense_lines: z.array(TrialBalanceLineSchema),
    expenses: z.number(),
    income_before_blue: z.number(),
    blue_deduction: z.number(),
    income: z.number(),
  })
  .openapi("TrialBalancePl");

export const TrialBalanceOtherSchema = z
  .object({
    revenue_lines: z.array(TrialBalanceLineSchema),
    revenue: z.number(),
    expense_lines: z.array(TrialBalanceLineSchema),
    expenses: z.number(),
  })
  .openapi("TrialBalanceOther");

export const TrialBalanceMonthSchema = z
  .object({
    month: z.number(),
    revenue: z.number(),
    expenses: z.number(),
    balance: z.number(),
    cumulative: z.number(),
  })
  .openapi("TrialBalanceMonth");

export const TrialBalanceBsRowSchema = z
  .object({
    key: z.string(),
    label: z.string(),
    opening: z.number(),
    closing: z.number(),
  })
  .openapi("TrialBalanceBsRow");

export const TrialBalanceBsSchema = z
  .object({
    asset_rows: z.array(TrialBalanceBsRowSchema),
    liability_rows: z.array(TrialBalanceBsRowSchema),
    owner_loan: z.number(),
    owner_borrowing: z.number(),
    capital: z.number(),
    income_before_blue: z.number(),
    opening_assets: z.number(),
    opening_liabilities_capital: z.number(),
    closing_assets: z.number(),
    closing_liabilities_capital: z.number(),
    opening_balanced: z.boolean(),
    closing_balanced: z.boolean(),
  })
  .openapi("TrialBalanceBs");

export const TrialBalanceReportSchema = z
  .object({
    year: z.number(),
    business: TrialBalancePlSchema,
    real_estate: TrialBalancePlSchema,
    other: TrialBalanceOtherSchema,
    monthly: z.array(TrialBalanceMonthSchema),
    balance_sheet: z.union([TrialBalanceBsSchema, z.null()]),
  })
  .openapi("TrialBalanceReport");

export const TrialBalanceResponseSchema = TrialBalanceReportSchema.extend({
  previous: TrialBalanceReportSchema,
}).openapi("TrialBalanceResponse");
