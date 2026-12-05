import { ReceiptSearchFilter } from "@utils";

/** 検索欄の入力値。金額は数値で持ち、未入力は null。 */
export interface FilterDraft {
  dateFrom: string;
  dateTo: string;
  amountMin: number | null;
  amountMax: number | null;
  payee: string;
}

export const emptyFilterDraft: FilterDraft = {
  dateFrom: "",
  dateTo: "",
  amountMin: null,
  amountMax: null,
  payee: "",
};

/** 金額入力の文字列を数値へ。空・解釈不能は null（未入力として扱う）。 */
export const parseAmountInput = (raw: string): number | null => {
  if (raw.trim() === "") return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
};

export const draftToFilter = (draft: FilterDraft): ReceiptSearchFilter => ({
  dateFrom: draft.dateFrom || undefined,
  dateTo: draft.dateTo || undefined,
  amountMin: draft.amountMin ?? undefined,
  amountMax: draft.amountMax ?? undefined,
  payee: draft.payee.trim() || undefined,
});

export const hasFilter = (filter: ReceiptSearchFilter): boolean =>
  filter.dateFrom !== undefined ||
  filter.dateTo !== undefined ||
  filter.amountMin !== undefined ||
  filter.amountMax !== undefined ||
  filter.payee !== undefined;
