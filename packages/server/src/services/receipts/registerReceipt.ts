/**
 * registerReceipt.ts — 証憑の読み取り結果の登録（services/receipts）。
 *
 * アップロード済みの領収書画像（fileId）に対して、利用者側で読み取った
 * 日付・金額・支払先・摘要（MCP で接続した自分の AI が付けた値など）を
 * そのまま証憑台帳へ記録する。サーバー側の読み取り・判定は行わない。
 * 記録した値は証憑の検索（日付・金額・取引先）の対象になり、link_receipt
 * で取引へ紐付けられる。帳簿への取引追加は呼び出し側の操作で行う。
 */
import {
  createStorageClient,
  receiptObjectKey,
  StorageError,
  StorageObjectNotFoundError,
} from "../../gateways/storageGateway";
import { loadStorageConfig } from "../../lib/config";
import { Db } from "../../lib/db";
import {
  allowedUploadContentTypes,
  MAX_UPLOAD_BYTES,
  normalizeContentType,
  UPLOAD_TOO_LARGE_MESSAGE,
} from "../../lib/uploadTypes";
import {
  isReceiptFileOwnedByAnotherTenant,
  receiptToApi,
  upsertReceiptExtraction,
} from "../../repositories/receiptRepository";
import { AnalyzeReceiptResponse, ReceiptResponse } from "../../schemas/receipt";
import { ReceiptAnalysisError } from "./resolveReceiptImage";

export interface RegisterReceiptInput {
  fileId: string;
  date?: string | null;
  amount?: number | null;
  payee?: string;
  description?: string;
  category?: string;
}

const dateRe = /^\d{4}-\d{2}-\d{2}$/;

/** YYYY-MM-DD で実在する日付か。 */
function isRealDate(value: string): boolean {
  if (!dateRe.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number) as [number, number, number];
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
}

/** 利用者側で付けた読み取り結果を証憑台帳へ記録し、証憑レコードを返す。 */
export async function registerReceipt(
  db: Db,
  input: RegisterReceiptInput,
): Promise<ReceiptResponse> {
  const date = input.date ?? null;
  if (date !== null && !isRealDate(date)) {
    throw new ReceiptAnalysisError(
      400,
      `日付は YYYY-MM-DD の実在する日付で指定してください: ${date}`,
    );
  }
  const amountRaw = input.amount ?? null;
  if (amountRaw !== null && !Number.isFinite(amountRaw)) {
    throw new ReceiptAnalysisError(400, "金額は数値で指定してください");
  }
  const amount = amountRaw === null ? null : Math.trunc(Math.abs(amountRaw));

  // 他テナント所有の fileId はストレージに触れず 404 で拒否する（IDOR 防止）。
  if (await isReceiptFileOwnedByAnotherTenant(db, input.fileId)) {
    throw new ReceiptAnalysisError(404, "証憑が見つかりません");
  }

  // 画像の実在とサイズ・MIME タイプはストレージの HEAD で確認する
  // （ファイル本体をメモリへ読み込まずに検証し、未アップロードの ID を台帳に作らない）。
  let mimeType: string;
  try {
    const storage = createStorageClient(loadStorageConfig());
    const key = receiptObjectKey(input.fileId);
    const head = await storage.head(key);
    if (!head) {
      throw new ReceiptAnalysisError(404, `ファイルが見つかりません: ${key}`);
    }
    if (head.size > MAX_UPLOAD_BYTES) {
      throw new ReceiptAnalysisError(400, UPLOAD_TOO_LARGE_MESSAGE);
    }
    mimeType = normalizeContentType(head.contentType);
    if (!(allowedUploadContentTypes as readonly string[]).includes(mimeType)) {
      throw new ReceiptAnalysisError(400, `対応していない画像形式です: ${head.contentType}`);
    }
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

  const category = input.category?.trim() ? input.category.trim() : null;
  const extracted: AnalyzeReceiptResponse = {
    date,
    amount,
    payee: input.payee ?? "",
    description: input.description ?? "",
    classification: {
      account: category ?? "未分類",
      confidence: null,
      source: "none",
      candidates: category ? [{ account: category, probability: 1 }] : [],
    },
    extractionSource: "manual",
  };
  const row = await upsertReceiptExtraction(db, input.fileId, mimeType, extracted);
  if (!row) throw new ReceiptAnalysisError(404, "証憑が見つかりません");
  return receiptToApi(row);
}
