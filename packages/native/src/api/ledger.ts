/**
 * ledger.ts — 帳簿（DB保存の取引）・CSV取込・科目判定のAPI。
 */
import * as sdk from "@etax/api-client";
import { File } from "expo-file-system";
import { dataOf, dataOrNull, longRequest, succeeded } from "./client";
import { encodeBase64, saveApiFile } from "./files";
import {
  AccountClassification,
  ImportCsvResponse,
  LedgerTransaction,
  LedgerTransactionInput,
  TransactionHistoryEntry,
} from "./types";

/** 帳簿の取引を取得する。year 省略時は全件。DB未接続の場合は null。 */
export async function fetchLedgerTransactions(
  year?: number,
): Promise<LedgerTransaction[] | null> {
  const data = await dataOrNull(sdk.listTransactions({ query: { year: year || undefined } }));
  return data?.transactions ?? null;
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
  return data?.history ?? null;
}

/** 全取引の変更履歴の既定の件数。 */
const RECENT_HISTORY_LIMIT = 100;

/** 全取引の変更履歴（新しい順）。取得できない場合は null。 */
export async function fetchRecentTransactionHistory(
  limit = RECENT_HISTORY_LIMIT,
): Promise<TransactionHistoryEntry[] | null> {
  const data = await dataOrNull(sdk.listTransactionHistory({ query: { limit } }));
  return data?.history ?? null;
}

/** 対象年の取引をまとめて置き換える。 */
export async function replaceYearLedgerTransactions(
  year: number,
  inputs: LedgerTransactionInput[],
): Promise<LedgerTransaction[]> {
  const data = await dataOf(
    sdk.replaceYearTransactions({ body: { year, transactions: inputs } }),
  );
  return data.transactions;
}

/** 帳簿PDFを取得し、ファイルに保存する。 */
export async function downloadLedgerPdf(year: number): Promise<File> {
  return saveApiFile(
    sdk.exportLedgerPdf({ ...longRequest, query: { year }, parseAs: "arrayBuffer" }),
    `帳簿_${year}.pdf`,
  );
}

/** CSV のバイト列を取り込む（Base64 で送り、文字コードの判定はサーバーで行う）。 */
export async function importCsvBytes(
  bytes: Uint8Array<ArrayBuffer>,
  filename: string,
): Promise<ImportCsvResponse> {
  return dataOf(
    sdk.importCsv({ ...longRequest, body: { filename, contentBase64: encodeBase64(bytes) } }),
  );
}

/** 勘定科目を1件判定する。 */
export async function classifyAccount(description: string): Promise<AccountClassification> {
  return dataOf(sdk.classifyAccount({ ...longRequest, body: { description } }));
}

/** 勘定科目をまとめて判定する。 */
export async function classifyAccountsBatch(
  descriptions: string[],
): Promise<AccountClassification[]> {
  const data = await dataOf(
    sdk.classifyAccountsBatch({
      ...longRequest,
      body: { items: descriptions.map((description) => ({ description })) },
    }),
  );
  return data.results;
}

/** 確定した科目を学習履歴に記録する。 */
export async function recordClassificationFeedback(
  description: string,
  account: string,
): Promise<void> {
  await succeeded(sdk.recordClassificationFeedback({ body: { description, account } }));
}
