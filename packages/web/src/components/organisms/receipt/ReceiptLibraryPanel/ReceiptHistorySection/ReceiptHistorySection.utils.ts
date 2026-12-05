import { ReceiptHistoryEntry } from "@types";
import { formatReceiptAmount } from "@utils/receiptDisplay";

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
    ? `${snapshot.extracted.date ?? "日付なし"} ${snapshot.extracted.payee} ${formatReceiptAmount(snapshot.extracted.amount)}`
    : "未解析の証憑";
  return snapshot.transaction_id !== null ? `${parts}（取引ID ${snapshot.transaction_id}）` : parts;
};
