/**
 * resolveReceiptImage.ts — 解析対象の領収書画像の解決（services/receipts）。
 *
 * 画像の受け取りは2経路:
 *   1. fileId: ストレージへ保存済みのもの（upload_receipt / presign 経由）。
 *   2. imageBase64 + mimeType: 直接渡す経路。
 * AI 解析・OCR 候補抽出・メタデータ登録で共用する。
 */
import {
  createStorageClient,
  receiptObjectKey,
  StorageError,
  StorageObjectNotFoundError,
} from "../../gateways/storageGateway";
import { loadStorageConfig } from "../../lib/config";
import { Db } from "../../lib/db";
import { BusinessError } from "../../lib/errors";
import {
  ALLOWED_UPLOAD_CONTENT_TYPES,
  MAX_UPLOAD_BYTES,
  UPLOAD_TOO_LARGE_MESSAGE,
} from "../../lib/uploadTypes";
import { isReceiptFileOwnedByAnotherTenant } from "../../repositories/receiptRepository";
import { ReceiptImage } from "./extractReceipt";

/** 領収書まわりの業務エラー。status は REST 側の HTTP ステータスに対応する。 */
export class ReceiptAnalysisError extends BusinessError {}

export interface ReceiptImageInput {
  fileId?: string;
  imageBase64?: string;
  mimeType?: string;
}

/** リクエストから解析対象の画像（Base64 + MIME）を解決する。 */
export async function resolveReceiptImage(
  input: ReceiptImageInput,
  db: Db | null = null,
): Promise<ReceiptImage> {
  if (input.fileId && input.imageBase64) {
    throw new ReceiptAnalysisError(400, "fileId と imageBase64 は同時に指定できません");
  }
  if (input.fileId) {
    // 他テナント所有の証憑をストレージから取得・外部送信させない（IDOR 防止）。
    if (db && (await isReceiptFileOwnedByAnotherTenant(db, input.fileId))) {
      throw new ReceiptAnalysisError(404, `ファイルが見つかりません: ${input.fileId}`);
    }
    const storageConfig = loadStorageConfig();
    try {
      const storage = createStorageClient(storageConfig);
      const key = receiptObjectKey(input.fileId);
      const head = await storage.head(key);
      if (!head) {
        throw new ReceiptAnalysisError(404, `ファイルが見つかりません: ${key}`);
      }
      if (head.size > MAX_UPLOAD_BYTES) {
        throw new ReceiptAnalysisError(400, UPLOAD_TOO_LARGE_MESSAGE);
      }
      const downloaded = await storage.download(key);
      if (!(ALLOWED_UPLOAD_CONTENT_TYPES as readonly string[]).includes(downloaded.mimeType)) {
        throw new ReceiptAnalysisError(
          400,
          `対応していない画像形式です: ${downloaded.mimeType}`,
        );
      }
      return { mimeType: downloaded.mimeType, dataBase64: downloaded.dataBase64 };
    } catch (e) {
      if (e instanceof ReceiptAnalysisError) throw e;
      if (e instanceof StorageObjectNotFoundError) {
        throw new ReceiptAnalysisError(404, e.message);
      }
      if (e instanceof StorageError) {
        throw new ReceiptAnalysisError(503, e.message);
      }
      throw e;
    }
  }
  if (input.imageBase64 && input.mimeType) {
    return { mimeType: input.mimeType, dataBase64: input.imageBase64 };
  }
  throw new ReceiptAnalysisError(
    400,
    "fileId、または imageBase64 と mimeType の組み合わせを指定してください",
  );
}
