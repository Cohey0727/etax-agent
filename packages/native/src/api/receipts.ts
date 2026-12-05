/**
 * receipts.ts — 領収書（証憑）の解析・一覧・紐付けのAPI。
 * 解析は署名付きURLでアップロードしてファイルIDで依頼し、
 * アップロードできない場合は画像を Base64 で直接渡す。
 */
import * as sdk from "@etax/api-client";
import { File } from "expo-file-system";
import { ApiError, dataOf, dataOrNull, longRequest } from "./client";
import {
  encodeBase64,
  isUploadableImageType,
  readLocalFileBytes,
  saveApiFile,
  uploadViaPresignedUrl,
} from "./files";
import { AnalyzeReceiptResponse, ReceiptRecord } from "./types";

/** 領収書の解析結果と、証憑台帳に記録されたファイルID（Base64 経路では記録されないので null）。 */
export interface AnalyzedReceipt {
  result: AnalyzeReceiptResponse;
  fileId: string | null;
}

/**
 * 領収書画像（端末上のURI）を読み取り、科目判定まで済んだ下書きを返す。
 * Base64 の直接渡しへ落とすのは、ファイルをアップロードできなかったときだけ。
 * 解析そのものの失敗はやり直さずに返す（同じ画像で解析を2回走らせない）。
 */
export async function analyzeReceiptImage(
  uri: string,
  mimeType: string,
): Promise<AnalyzedReceipt> {
  if (!isUploadableImageType(mimeType)) {
    throw new Error("対応していないファイル形式です（JPEG / PNG / WebP / GIF のみ）");
  }
  const bytes = await readLocalFileBytes(uri);
  const fileId = await uploadViaPresignedUrl(bytes, mimeType).catch(() => null);
  if (fileId) {
    const result = await dataOf(sdk.analyzeReceipt({ ...longRequest, body: { fileId } }));
    return { result, fileId };
  }
  const result = await dataOf(
    sdk.analyzeReceipt({
      ...longRequest,
      body: { imageBase64: encodeBase64(bytes), mimeType },
    }),
  );
  return { result, fileId: null };
}

/** 証憑の一覧を取得する。DB未接続の場合は null。 */
export async function fetchReceipts(): Promise<ReceiptRecord[] | null> {
  const data = await dataOrNull(sdk.listReceipts());
  return data?.receipts ?? null;
}

/** 証憑を取引へ紐付ける。 */
export async function linkReceipt(
  fileId: string,
  transactionId: number,
): Promise<ReceiptRecord> {
  const data = await dataOf(
    sdk.linkReceipt({ path: { fileId }, body: { transaction_id: transactionId } }),
  );
  if (!data.receipt) throw new ApiError(500, "証憑の紐付けに失敗しました");
  return data.receipt;
}

/** 証憑と取引の紐付けを外す。 */
export async function unlinkReceipt(fileId: string): Promise<void> {
  await dataOf(sdk.unlinkReceipt({ path: { fileId } }));
}

/** 証憑画像を認証付きで取得し、ファイルに保存する。 */
export async function downloadReceiptContent(fileId: string): Promise<File> {
  return saveApiFile(
    sdk.getReceiptContent({ ...longRequest, path: { fileId }, parseAs: "arrayBuffer" }),
    `receipt-${fileId}.img`,
  );
}
