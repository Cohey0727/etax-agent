/**
 * ledger.ts — 帳簿（DB保存の取引）とレポートの API 呼び出し。
 */
import * as sdk from "@etax/api-client";
import {
  CashFlowReport,
  FetchCashFlowRequest,
  FetchTrialBalanceRequest,
  FreeeTrialBalance,
  LedgerTransaction,
  LedgerTransactionInput,
  TransactionHistoryEntry,
  TrialBalanceResponse,
} from "@types";
import { dataOf, dataOrNull, saveBlob } from "./apiResult";

/**
 * 帳簿の取引を取得する。year 省略時は全件。
 * 帳簿DBが未接続（503）の場合は null を返す（呼び出し側で未接続表示にする）。
 */
export async function fetchLedgerTransactions(year?: number): Promise<LedgerTransaction[] | null> {
  const data = await dataOrNull(sdk.listTransactions({ query: { year: year || undefined } }));
  return data ? data.transactions : null;
}

/** 帳簿PDFをダウンロードする（サーバーで生成されたPDFをそのまま保存する）。 */
export async function downloadLedgerPdf(year: number): Promise<void> {
  await saveBlob(sdk.exportLedgerPdf({ query: { year }, parseAs: "blob" }), `帳簿_${year}.pdf`);
}

/** 帳簿に取引を1件追加する。 */
export async function createLedgerTransaction(
  input: LedgerTransactionInput,
): Promise<LedgerTransaction> {
  const data = await dataOf(sdk.createTransaction({ body: input }));
  if (!data.transaction) throw new Error("取引の登録に失敗しました");
  return data.transaction;
}

/** 帳簿の取引を1件更新する。 */
export async function updateLedgerTransaction(
  id: number,
  input: LedgerTransactionInput,
): Promise<LedgerTransaction> {
  const data = await dataOf(sdk.updateTransaction({ path: { id }, body: input }));
  if (!data.transaction) throw new Error("取引の更新に失敗しました");
  return data.transaction;
}

/** 帳簿の取引を1件削除する。 */
export async function deleteLedgerTransaction(id: number): Promise<void> {
  await dataOf(sdk.deleteTransaction({ path: { id } }));
}

/** 取引1件の変更履歴（新しい順）。取得できない場合は null。 */
export async function fetchTransactionHistory(
  transactionId: number,
): Promise<TransactionHistoryEntry[] | null> {
  const data = await dataOrNull(sdk.getTransactionHistory({ path: { id: transactionId } }));
  return data ? data.history : null;
}

/** 全取引の変更履歴の既定の件数。 */
const RECENT_HISTORY_LIMIT = 100;

/** 全取引の変更履歴（新しい順、削除済み取引の履歴を含む）。取得できない場合は null。 */
export async function fetchRecentTransactionHistory(
  limit = RECENT_HISTORY_LIMIT,
): Promise<TransactionHistoryEntry[] | null> {
  const data = await dataOrNull(sdk.listTransactionHistory({ query: { limit } }));
  return data ? data.history : null;
}

/** 試算表レポート（当年＋前年）を計算系APIから取得する。 */
export async function fetchTrialBalance(
  request: FetchTrialBalanceRequest,
): Promise<TrialBalanceResponse> {
  return dataOf(sdk.calculateTrialBalance({ body: request }));
}

/** 資金繰りレポート（実績＋未消込請求書の入金予定）をサーバーから取得する。 */
export async function fetchCashFlowReport(
  request: FetchCashFlowRequest = {},
): Promise<CashFlowReport> {
  return dataOf(sdk.getCashFlowReport({ query: request }));
}

/** freee試算表（取り込み済みの実績データ）。未取り込みなら null。 */
export async function fetchFreeeTrialBalance(): Promise<FreeeTrialBalance | null> {
  return dataOrNull(sdk.getFreeeTrialBalance());
}
