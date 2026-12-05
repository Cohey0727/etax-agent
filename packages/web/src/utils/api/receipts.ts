/**
 * receipts.ts — 領収書（証憑）の API 呼び出し。
 */
import * as sdk from "@etax/api-client";
import { AnalyzeReceiptResponse, ReceiptHistoryEntry, ReceiptRecord } from "@types";
import { fileToBase64 } from "../file";
import { compressImageForUpload } from "../imageCompression";
import { dataOf, dataOrNull, isUploadableImageType, putToPresignedUrl } from "./apiResult";

/** 領収書画像の解析結果。fileId は証憑台帳に記録された証憑（Base64 で解析した場合は null）。 */
export interface AnalyzedReceipt {
  result: AnalyzeReceiptResponse;
  fileId: string | null;
}

/** 受け口URLへ画像を上げ、そのファイルIDを返す。受け口URLを発行できなければ null。 */
async function uploadReceiptBlob(data: Blob): Promise<string | null> {
  const contentType = data.type;
  if (!isUploadableImageType(contentType)) return null;
  const presign = await dataOrNull(sdk.presignUploadFile({ body: { contentType } }));
  if (!presign) return null;
  await putToPresignedUrl(data, presign.uploadUrl);
  return presign.fileId;
}

/**
 * 領収書画像を証憑としてアップロードだけ行い、ファイルIDを返す。
 * AI による自動判定が使えない使い方（匿名など）向けで、解析は依頼しない。
 * 受け口URLを発行できないときは保存できないため null を返す。
 */
export async function uploadReceiptImage(file: File): Promise<string | null> {
  if (!isUploadableImageType(file.type)) return null;
  return uploadReceiptBlob(await compressImageForUpload(file));
}

/**
 * 領収書画像を読み取り、科目判定まで済んだ帳簿ドラフトを返す。
 * 基本フロー: 受け口URLでサーバーへアップロードし、
 * ファイルIDで解析を依頼する（解析結果は証憑台帳に残る）。受け口URLを
 * 発行できない（ストレージ未設定）ときだけ、画像を Base64 で直接渡して解析する。
 * アップロードや解析の失敗では解析し直さない（同じ画像を AI に2回送らない）。
 */
export async function analyzeReceiptImage(file: File): Promise<AnalyzedReceipt> {
  const data = await compressImageForUpload(file);
  const fileId = await uploadReceiptBlob(data);
  if (fileId) {
    return { result: await dataOf(sdk.analyzeReceipt({ body: { fileId } })), fileId };
  }
  const mimeType = data.type;
  if (!isUploadableImageType(mimeType)) {
    throw new Error("対応していないファイル形式です（JPEG / PNG / WebP / GIF のみ）");
  }
  const result = await dataOf(
    sdk.analyzeReceipt({ body: { imageBase64: await fileToBase64(data), mimeType } }),
  );
  return { result, fileId: null };
}

/** 証憑の検索条件（解析結果の日付・金額・取引先で絞り込む）。 */
export interface ReceiptSearchFilter {
  dateFrom?: string;
  dateTo?: string;
  amountMin?: number;
  amountMax?: number;
  payee?: string;
}

/** 証憑の一覧を取得する。帳簿DBが未接続（503）の場合は null。 */
export async function fetchReceipts(
  filter: ReceiptSearchFilter = {},
): Promise<ReceiptRecord[] | null> {
  const data = await dataOrNull(
    sdk.listReceipts({
      query: {
        date_from: filter.dateFrom || undefined,
        date_to: filter.dateTo || undefined,
        amount_min: filter.amountMin,
        amount_max: filter.amountMax,
        payee: filter.payee || undefined,
      },
    }),
  );
  return data ? data.receipts : null;
}

/** 証憑1件の変更履歴（新しい順）。取得できない場合は null。 */
export async function fetchReceiptHistory(
  receiptId: number,
): Promise<ReceiptHistoryEntry[] | null> {
  const data = await dataOrNull(sdk.getReceiptHistory({ path: { id: receiptId } }));
  return data ? data.history : null;
}

/** 証憑を取引へ紐付ける。 */
export async function linkReceipt(fileId: string, transactionId: number): Promise<ReceiptRecord> {
  const data = await dataOf(
    sdk.linkReceipt({ path: { fileId }, body: { transaction_id: transactionId } }),
  );
  if (!data.receipt) throw new Error("証憑の紐付けに失敗しました");
  return data.receipt;
}

/** 証憑と取引の紐付けを外す。 */
export async function unlinkReceipt(fileId: string): Promise<void> {
  await dataOf(sdk.unlinkReceipt({ path: { fileId } }));
}
