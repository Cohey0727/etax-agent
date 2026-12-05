/**
 * receiptDisplay.ts — 証憑一覧の金額・紐付け先取引の表示。
 */
import { LedgerTransaction } from "@types";
import { formatYen } from "./format";

/** 金額の表示（未解析は —）。 */
export const formatReceiptAmount = (value: number | null | undefined): string =>
  value === null || value === undefined ? "—" : formatYen(Math.abs(value));

/** 紐付け先の取引の表示名。 */
export const transactionLabel = (tx: LedgerTransaction): string =>
  `${tx.date} ${tx.description || "（摘要なし）"} ${formatReceiptAmount(tx.amount)}`;
