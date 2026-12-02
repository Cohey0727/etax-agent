import { LedgerTransaction, ReceiptHistoryEntry } from "@types";
import { ReceiptSearchFilter, formatYen } from "@utils";

/** 金額の表示（未解析は —）。 */
export const formatAmount = (value: number | null | undefined): string =>
  value === null || value === undefined ? "—" : formatYen(Math.abs(value));

/** 紐付け先の取引の表示名。 */
export const transactionLabel = (tx: LedgerTransaction): string =>
  `${tx.date} ${tx.description || "（摘要なし）"} ${formatAmount(tx.amount)}`;

/** 履歴の操作種別の表示名。 */
export const historyActionLabels: Record<string, string> = {
  created: "登録",
  updated: "解析結果の更新",
  linked: "紐付け",
  unlinked: "紐付け解除",
};

/** 履歴1件の要約（変更後、無ければ変更前スナップショットから作る）。 */
export const historySummary = (entry: ReceiptHistoryEntry): string => {
  const snapshot = entry.after ?? entry.before;
  if (!snapshot) return "";
  const parts = snapshot.extracted
    ? `${snapshot.extracted.date ?? "日付なし"} ${snapshot.extracted.payee} ${formatAmount(snapshot.extracted.amount)}`
    : "未解析の証憑";
  return snapshot.transaction_id !== null ? `${parts}（取引ID ${snapshot.transaction_id}）` : parts;
};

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
