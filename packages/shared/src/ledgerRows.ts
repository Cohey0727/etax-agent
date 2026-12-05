/**
 * ledgerRows.ts — 帳簿に保存した取引の行と画面共通の Transaction の変換と、
 * 選択欄などから受け取った文字列を収入区分・所得区分として受け取る判定。
 */
import { fixedAssetIncomeTypeLabels, FixedAssetIncomeType } from "./fixedAssetLedger";
import { IncomeType, Transaction, validIncomeTypes } from "./types";

/** 帳簿に保存した取引の行のうち、Transaction への変換に使う項目。 */
export interface LedgerRow {
  date: string;
  /** 割り当て年度（この取引を計上する年）。 */
  fiscal_year: number;
  description: string;
  amount: number;
  account: string;
  category: string;
  /** 保存値は文字列。収入区分の値でないものは other として読む。 */
  income_type: string;
  tax_category: string;
  /** 事業専用割合（家事按分、0〜100の整数）。 */
  business_ratio_percent: number;
  business_ratio_basis: string;
  counterparty: string;
}

/** 帳簿へ保存するときの取引の入力。 */
export interface LedgerRowInput extends Omit<LedgerRow, "income_type"> {
  income_type: IncomeType;
}

/** 選択欄などから受け取った文字列が、取引の収入区分の値か。 */
export function isIncomeType(value: string): value is IncomeType {
  return validIncomeTypes.has(value);
}

/** 選択欄などから受け取った文字列が、固定資産の所得区分の値か。 */
export function isFixedAssetIncomeType(value: string): value is FixedAssetIncomeType {
  return Object.prototype.hasOwnProperty.call(fixedAssetIncomeTypeLabels, value);
}

/** 帳簿の行を画面共通の Transaction へ変換する。 */
export function ledgerRowToTransaction(row: LedgerRow): Transaction {
  return {
    date: row.date,
    year: row.fiscal_year,
    description: row.description,
    amount: row.amount,
    account: row.account,
    category: row.category,
    // DB の列は text なので、収入区分の値でないものは other として扱う
    income_type: isIncomeType(row.income_type) ? row.income_type : "other",
    tax_category: row.tax_category,
    business_ratio_percent: row.business_ratio_percent,
    business_ratio_basis: row.business_ratio_basis,
    counterparty: row.counterparty,
  };
}

/** 画面共通の Transaction を帳簿保存用の入力へ変換する。 */
export function transactionToLedgerInput(tx: Transaction): LedgerRowInput {
  return {
    date: tx.date,
    fiscal_year: tx.year,
    description: tx.description,
    amount: tx.amount,
    account: tx.account,
    category: tx.category,
    income_type: tx.income_type,
    tax_category: tx.tax_category,
    business_ratio_percent: tx.business_ratio_percent ?? 100,
    business_ratio_basis: tx.business_ratio_basis ?? "",
    counterparty: tx.counterparty ?? "",
  };
}
