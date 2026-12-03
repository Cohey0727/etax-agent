/**
 * mcpToolKit.ts — MCP ツール群の共通部品（services/mcp）。
 *
 * ツール定義の型・引数プロパティの雛形・引数変換と DB 取得などの
 * ヘルパーを、ドメイン別のツールモジュール（mcpTools / mcpProfileTools 等）
 * で共有するために切り出したもの。計算そのものは持たない。
 */
import {
  AgricultureInput,
  BUSINESS_KINDS,
  BlueDeductionOptions,
  BusinessKind,
  DeductionInputs,
  EMPTY_DEDUCTION_INPUTS,
  EMPTY_MISC_INCOME,
  EMPTY_SALARY_INCOME,
  EMPTY_TAX_CREDIT_INPUTS,
  ExpandedIncomeInput,
  FilingType,
  IncomeType,
  ListedDividendMode,
  MiscIncomeInput,
  SalaryIncomeInput,
  StockTransferCategoryInput,
  TaxCreditInputs,
  Transaction,
  VALID_INCOME_TYPES,
  normalizeAgricultureInput,
  normalizeExpandedIncomeInput,
} from "@etax/shared";
import { Db, getDb } from "../../lib/db";
import { agentChatDenialReason, imageAnalysisDenialReason } from "../../lib/accessProfile";
import { databaseUnavailableMessage } from "../../lib/errors";
import { TransactionRow } from "../../repositories/schema";
import { emptyTaxpayerProfile } from "../../repositories/taxpayerRepository";
import { XtxTaxpayerRequest, XtxTaxpayerSchema } from "../../schemas/etax";
import {
  effectiveFiscalYear,
  listTransactionRows,
} from "../../repositories/transactionRepository";

export interface McpToolDef {
  name: string;
  description: string;
  inputSchema: {
    type: "object";
    properties: Record<string, unknown>;
    required?: string[];
  };
}

export interface McpToolResult {
  content: { type: "text"; text: string }[];
  isError?: boolean;
}

/** ツール1件の実行関数（引数は検証前の生 JSON）。 */
export type McpToolHandler = (args: Record<string, unknown>) => Promise<McpToolResult>;

/** ドメイン別ツールモジュールが公開する形（定義と実行関数の対応表）。 */
export interface McpToolModule {
  tools: McpToolDef[];
  handlers: Record<string, McpToolHandler>;
}

export const yearProperty = { type: "integer", description: "対象年（西暦）" };

export const filingTypeProperty = {
  type: "string",
  enum: ["blue65", "blue55", "blue10", "white"],
  description: "申告の種類（青色申告特別控除の区分、任意。既定は blue65）",
};

export const realEstateScaleProperty = {
  type: "boolean",
  description: "不動産貸付けが事業的規模か（任意。既定は false）",
};

export const businessKindProperty = {
  type: "string",
  enum: [...BUSINESS_KINDS],
  description:
    "簡易課税の事業区分（任意。既定は services）: wholesale 第1種・卸売業 90% / retail 第2種・小売業 80% / manufacturing 第3種・製造業等 70% / other 第4種・その他 60% / services 第5種・サービス業等 50% / real_estate 第6種・不動産業 40%",
};

/** 簡易課税の事業区分の引数。未指定・不正なら undefined（既定の第5種）。 */
export function businessKindArg(args: Record<string, unknown>): BusinessKind | undefined {
  const kind = args["business_kind"];
  return BUSINESS_KINDS.find((k) => k === kind);
}

/** DB を必須とするツール用。接続できなければエラーを投げる。 */
export function requireDb(): Db {
  const db = getDb();
  if (!db) throw new Error(databaseUnavailableMessage);
  return db;
}

/** AI チャットツールの可否を検査する。匿名利用では提供しない。 */
export function assertAgentChatAllowed(): void {
  const reason = agentChatDenialReason();
  if (reason) throw new Error(reason);
}

/** 画像の自動判定（AI 読み取り・科目判定）が使えるかを検証する。 */
export function assertImageAnalysisAllowed(): void {
  const reason = imageAnalysisDenialReason();
  if (reason) throw new Error(reason);
}

/** DB行を shared の取引形式へ変換する（year は割り当て年度）。 */
export function rowToTransaction(row: TransactionRow): Transaction {
  return {
    date: row.date,
    year: effectiveFiscalYear(row),
    description: row.description,
    amount: row.amount,
    account: row.account,
    category: row.category,
    income_type: row.incomeType as IncomeType,
    tax_category: row.taxCategory,
    business_ratio_percent: row.businessRatioPercent,
    business_ratio_basis: row.businessRatioBasis,
    counterparty: row.counterparty,
  };
}

/** DB行を指定した割り当て年度の shared 取引形式へ変換する。 */
export function rowsToTransactions(rows: TransactionRow[], year: number): Transaction[] {
  return rows.filter((row) => effectiveFiscalYear(row) === year).map(rowToTransaction);
}

/** 対象年の帳簿取引（shared 形式）をDBから取る（年度絞り込みは SQL 側）。 */
export async function ledgerTransactions(db: Db, year: number): Promise<Transaction[]> {
  return rowsToTransactions(await listTransactionRows(db, undefined, year), year);
}

/** 所得控除の入力を、未指定項目ゼロで補完する（ネストも1段だけ補完）。 */
export function mergeDeductionInputs(input: unknown): DeductionInputs {
  if (typeof input !== "object" || input === null) return EMPTY_DEDUCTION_INPUTS;
  const partial = input as Partial<DeductionInputs>;
  return {
    ...EMPTY_DEDUCTION_INPUTS,
    ...partial,
    lifeInsurance: { ...EMPTY_DEDUCTION_INPUTS.lifeInsurance, ...(partial.lifeInsurance ?? {}) },
    earthquakeInsurance: {
      ...EMPTY_DEDUCTION_INPUTS.earthquakeInsurance,
      ...(partial.earthquakeInsurance ?? {}),
    },
    dependents: { ...EMPTY_DEDUCTION_INPUTS.dependents, ...(partial.dependents ?? {}) },
    disability: { ...EMPTY_DEDUCTION_INPUTS.disability, ...(partial.disability ?? {}) },
  };
}

/** 税額控除の入力を、未指定項目ゼロで補完する。 */
export function mergeTaxCreditInputs(input: unknown): TaxCreditInputs {
  if (typeof input !== "object" || input === null) return EMPTY_TAX_CREDIT_INPUTS;
  return { ...EMPTY_TAX_CREDIT_INPUTS, ...(input as Partial<TaxCreditInputs>) };
}

/** 収入区分の検証。未指定は undefined（既定は呼び出し先が決める）、不正な値はエラーにする。 */
export function parseIncomeType(value: unknown): IncomeType | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value === "string" && VALID_INCOME_TYPES.has(value)) return value as IncomeType;
  throw new Error(`income_type が不正です: ${String(value)}`);
}

/** 数値引数。未指定なら fallback、不正な型はエラーにする。 */
export function numArg(args: Record<string, unknown>, key: string, fallback = 0): number {
  const value = args[key];
  if (value === undefined || value === null) return fallback;
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(`${key} は数値で渡してください`);
  }
  return Math.trunc(value);
}

/** 数値引数（nullable）。未指定は null。 */
export function nullableNumArg(args: Record<string, unknown>, key: string): number | null {
  const value = args[key];
  if (value === undefined || value === null) return null;
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(`${key} は数値で渡してください`);
  }
  return Math.trunc(value);
}

const FILING_TYPES: readonly string[] = ["blue65", "blue55", "blue10", "white"];

/** 申告設定の引数（filing_type / real_estate_business_scale）を計算用オプションに変換する。 */
export function filingOptionsArg(args: Record<string, unknown>): BlueDeductionOptions {
  const filingType = args["filing_type"];
  return {
    filingType: typeof filingType === "string" && FILING_TYPES.includes(filingType)
      ? (filingType as FilingType)
      : undefined,
    realEstateBusinessScale: args["real_estate_business_scale"] === true,
  };
}

/** 雑所得の引数を入力形式に変換する。未指定・不正なら空。 */
export function miscIncomeArg(args: Record<string, unknown>): MiscIncomeInput {
  const raw = args["misc_income"];
  if (typeof raw !== "object" || raw === null) return EMPTY_MISC_INCOME;
  const rec = raw as Record<string, unknown>;
  const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? Math.trunc(v) : 0);
  return {
    revenue: num(rec["revenue"]),
    income: num(rec["income"]),
    kubun: num(rec["kubun"]),
    pensionRevenue: num(rec["pensionRevenue"]),
    pensionOver65: rec["pensionOver65"] === true,
    businessRevenue: num(rec["businessRevenue"]),
    businessIncome: num(rec["businessIncome"]),
    businessKubun: num(rec["businessKubun"]),
  };
}

/** 給与所得の引数を入力形式に変換する。未指定・不正なら空。 */
export function salaryIncomeArg(args: Record<string, unknown>): SalaryIncomeInput {
  const raw = args["salary_income"];
  if (typeof raw !== "object" || raw === null) return EMPTY_SALARY_INCOME;
  const rec = raw as Record<string, unknown>;
  return {
    revenue: typeof rec["revenue"] === "number" && Number.isFinite(rec["revenue"])
      ? Math.trunc(rec["revenue"])
      : 0,
    adjustmentEligible: rec["adjustmentEligible"] === true,
  };
}

/** 上場分の配当の課税方式。未指定・不正な値は総合課税として扱う（正規化と同じ既定）。 */
function listedDividendModeArg(value: unknown): ListedDividendMode {
  return value === "separate" || value === "none" ? value : "comprehensive";
}

/** camelCase と REST ワイヤ形式（snake_case）の両方のキーを許容する補助。 */
function pickKey(rec: Record<string, unknown>, camel: string, snake: string): unknown {
  return rec[camel] !== undefined ? rec[camel] : rec[snake];
}

/**
 * 拡張所得（配当・一時・株式等譲渡）の引数を入力形式に変換する。
 * camelCase と REST ワイヤ形式（snake_case）の両方を受け付ける。
 * 未指定なら undefined、指定があれば欠けた項目は正規化で補う。
 */
export function expandedIncomeArg(args: Record<string, unknown>): ExpandedIncomeInput | undefined {
  const raw = args["expanded_income"];
  if (typeof raw !== "object" || raw === null) return undefined;
  const rec = raw as Record<string, unknown>;
  const obj = (v: unknown): Record<string, unknown> =>
    typeof v === "object" && v !== null ? (v as Record<string, unknown>) : {};
  const num = (v: unknown): number =>
    typeof v === "number" && Number.isFinite(v) ? Math.trunc(v) : 0;
  const str = (v: unknown): string => (typeof v === "string" ? v : "");
  const category = (v: unknown): StockTransferCategoryInput => {
    const c = obj(v);
    return {
      revenue: num(c["revenue"]),
      otherRevenue: num(pickKey(c, "otherRevenue", "other_revenue")),
      acquisitionCost: num(pickKey(c, "acquisitionCost", "acquisition_cost")),
      transferFees: num(pickKey(c, "transferFees", "transfer_fees")),
      otherExpenses: num(pickKey(c, "otherExpenses", "other_expenses")),
    };
  };
  const dividend = obj(rec["dividend"]);
  const stocks = obj(rec["stocks"]);
  const rawSpecialAccounts = pickKey(stocks, "specialAccounts", "special_accounts");
  const accountsRaw = Array.isArray(rawSpecialAccounts) ? rawSpecialAccounts : [];
  return normalizeExpandedIncomeInput({
    temp: {
      revenue: num(obj(rec["temp"])["revenue"]),
      expenses: num(obj(rec["temp"])["expenses"]),
    },
    dividend: {
      listedRevenue: num(pickKey(dividend, "listedRevenue", "listed_revenue")),
      listedTrustRevenue: num(pickKey(dividend, "listedTrustRevenue", "listed_trust_revenue")),
      listedWithholding: num(pickKey(dividend, "listedWithholding", "listed_withholding")),
      listedMode: listedDividendModeArg(pickKey(dividend, "listedMode", "listed_mode")),
      generalRevenue: num(pickKey(dividend, "generalRevenue", "general_revenue")),
      generalTrustRevenue: num(pickKey(dividend, "generalTrustRevenue", "general_trust_revenue")),
      generalWithholding: num(pickKey(dividend, "generalWithholding", "general_withholding")),
      interestExpense: num(pickKey(dividend, "interestExpense", "interest_expense")),
    },
    stocks: {
      general: category(stocks["general"]),
      listed: category(stocks["listed"]),
      listedWithholding: num(pickKey(stocks, "listedWithholding", "listed_withholding")),
      specialAccounts: accountsRaw.map((a) => {
        const account = obj(a);
        return {
          brokerName: str(pickKey(account, "brokerName", "broker_name")),
          branchName: str(pickKey(account, "branchName", "branch_name")),
          withholdingAccount: pickKey(account, "withholdingAccount", "withholding_account") === true,
          revenue: num(account["revenue"]),
          cost: num(account["cost"]),
          withholding: num(account["withholding"]),
        };
      }),
    },
  });
}

/**
 * 農業所得の引数を入力形式に変換する。camelCase と REST ワイヤ形式（snake_case）の両方を受け付ける。
 * 未指定なら undefined、指定があれば欠けた項目は正規化で補う。
 * 農業所得は帳簿の取引とは混ぜず、申告入力として独立に扱う。
 */
export function agricultureArg(args: Record<string, unknown>): AgricultureInput | undefined {
  const raw = args["agriculture"];
  if (typeof raw !== "object" || raw === null) return undefined;
  const rec = raw as Record<string, unknown>;
  const num = (v: unknown): number =>
    typeof v === "number" && Number.isFinite(v) ? Math.trunc(v) : 0;
  const rawExpenseTotals = pickKey(rec, "expenseTotals", "expense_totals");
  const expenseRaw =
    typeof rawExpenseTotals === "object" && rawExpenseTotals !== null
      ? (rawExpenseTotals as Record<string, unknown>)
      : {};
  const expenseTotals: Record<string, number> = {};
  for (const [name, value] of Object.entries(expenseRaw)) {
    expenseTotals[name] = num(value);
  }
  const farmNameRaw = pickKey(rec, "farmName", "farm_name");
  return normalizeAgricultureInput({
    farmName: typeof farmNameRaw === "string" ? farmNameRaw : "",
    salesAmount: num(pickKey(rec, "salesAmount", "sales_amount")),
    householdConsumption: num(pickKey(rec, "householdConsumption", "household_consumption")),
    miscRevenue: num(pickKey(rec, "miscRevenue", "misc_revenue")),
    produceOpeningInventory: num(
      pickKey(rec, "produceOpeningInventory", "produce_opening_inventory"),
    ),
    produceClosingInventory: num(
      pickKey(rec, "produceClosingInventory", "produce_closing_inventory"),
    ),
    otherOpeningInventory: num(pickKey(rec, "otherOpeningInventory", "other_opening_inventory")),
    otherClosingInventory: num(pickKey(rec, "otherClosingInventory", "other_closing_inventory")),
    expenseTotals,
    familyWorkerSalary: num(pickKey(rec, "familyWorkerSalary", "family_worker_salary")),
    familyWorkerDeduction: num(pickKey(rec, "familyWorkerDeduction", "family_worker_deduction")),
    badDebtProvisionIn: num(pickKey(rec, "badDebtProvisionIn", "bad_debt_provision_in")),
    badDebtProvisionBack: num(pickKey(rec, "badDebtProvisionBack", "bad_debt_provision_back")),
    cultivationCostDeduction: num(
      pickKey(rec, "cultivationCostDeduction", "cultivation_cost_deduction"),
    ),
    beefCattleExemptionAmount: num(
      pickKey(rec, "beefCattleExemptionAmount", "beef_cattle_exemption_amount"),
    ),
  });
}

/**
 * 納税者情報の引数を XTX・様式 PDF の入力形式にする。ツールの説明では主な項目
 * 以外を任意としているため、欠けた項目は空文字で補う（空の必須項目は XTX の
 * 生成側が不足項目として案内する）。文字列でない値はエラーにする。
 */
export function taxpayerArg(value: unknown): XtxTaxpayerRequest {
  const parsed = XtxTaxpayerSchema.partial().safeParse(value);
  if (!parsed.success) {
    throw new Error("taxpayer（納税者情報）は各項目を文字列にしたオブジェクトで渡してください");
  }
  return { ...emptyTaxpayerProfile(), ...parsed.data };
}

export { todayInTokyo } from "../../lib/todayInTokyo";

/** 値を JSON テキスト1件のツール結果にする。 */
export function textResult(value: unknown): McpToolResult {
  return { content: [{ type: "text", text: JSON.stringify(value, null, 2) }] };
}

/** 年度引数の検証（REST の year 検証と同じ範囲）。 */
export function yearArg(args: Record<string, unknown>, key = "year"): number {
  const year = Number(args[key]);
  if (!Number.isInteger(year) || year < 1900 || year > 2200) {
    throw new Error(`${key} が不正です`);
  }
  return year;
}

/** PostgreSQL の integer 列の上限（REST の IdSchema と一致）。 */
const MAX_INT4 = 2_147_483_647;

/** ID 引数の検証（PostgreSQL int4 範囲の正の整数）。 */
export function idArg(args: Record<string, unknown>, key: string): number {
  const id = Number(args[key]);
  if (!Number.isInteger(id) || id <= 0 || id > MAX_INT4) {
    throw new Error(`${key} は正の整数で渡してください`);
  }
  return id;
}
