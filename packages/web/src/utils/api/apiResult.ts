/**
 * apiResult.ts — 生成した API 関数の結果の取り出しと、画面向けの共通の流れ。
 *
 * 呼び出しはすべて OpenAPI から生成した @etax/api-client の関数で行い、ここでは
 * 応答の取り出し（エラーの例外化・未接続時の null）と、署名付き URL での
 * アップロード、ファイルの保存だけを持つ。パスやリクエストの形は手書きしない。
 */
import * as sdk from "@etax/api-client";
import { PresignUploadFileRequest, UploadableImageMimeType } from "@etax/api-client";
import { client } from "@etax/api-client/client";
import { compressImageForUpload } from "../imageCompression";

/** API がエラー応答を返したときの例外。呼び出し側は status で扱いを分ける（503 = DB 未接続など）。 */
export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

let unauthorizedHandler: (() => void) | null = null;

/**
 * API が 401（ログインしていない・ログインが切れた）を返したときに呼ぶ処理を登録する。
 * 取得系は失敗を null で返すため、呼び出し元だけでは「DB 未接続」と区別できない。
 */
export const setUnauthorizedHandler = (handler: (() => void) | null): void => {
  unauthorizedHandler = handler;
};

client.interceptors.response.use((response) => {
  if (response.status === 401) unauthorizedHandler?.();
  return response;
});

const defaultErrorMessage = "通信に失敗しました。時間をおいて再度お試しください";

/** 生成した API 関数の結果（成功ならデータ、失敗ならエラー応答の中身）。 */
export interface ApiResult<T> {
  data?: T;
  error?: unknown;
  response?: Response;
}

/** エラー応答（{ error: string }）の文言。無ければ undefined。 */
export function errorMessageOf(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null || !("error" in error)) return undefined;
  return typeof error.error === "string" ? error.error : undefined;
}

/** 結果のデータを取り出す。エラー応答は ApiError で投げる。 */
export async function dataOf<T>(
  pending: Promise<ApiResult<T>>,
  fallback = defaultErrorMessage,
): Promise<T> {
  const { data, error, response } = await pending;
  if (response?.ok && data !== undefined) return data;
  // 応答が無いのは通信自体の失敗（中断を含む）。元の例外があればそのまま伝える。
  if (!response && error instanceof Error) throw error;
  throw new ApiError(response?.status ?? 0, errorMessageOf(error) ?? fallback);
}

/**
 * 取得できないこと（DB 未接続など）が正常系に含まれる呼び出し。
 * エラー応答・通信の失敗はどちらも null。
 */
export async function dataOrNull<T>(pending: Promise<ApiResult<T>>): Promise<T | null> {
  try {
    const { data, response } = await pending;
    return response?.ok && data !== undefined ? data : null;
  } catch {
    return null;
  }
}

/** 成功したかどうかだけを返す（通信の失敗も失敗）。 */
export async function succeeded(pending: Promise<ApiResult<unknown>>): Promise<boolean> {
  try {
    return (await pending).response?.ok ?? false;
  } catch {
    return false;
  }
}

/** 署名付き URL でアップロードできる画像の形式。 */
const uploadableImageTypes: readonly string[] = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
] satisfies UploadableImageMimeType[];

/** 署名付き URL でアップロードできる画像の形式か。 */
export function isUploadableImageType(type: string): type is UploadableImageMimeType {
  return uploadableImageTypes.includes(type);
}

/** 署名付き URL でアップロードできるファイルの形式か（画像と PDF）。 */
function isPresignContentType(type: string): type is PresignUploadFileRequest["contentType"] {
  return isUploadableImageType(type) || type === "application/pdf";
}

/** 署名付きURLへファイルを直接アップロードする（APIサーバーはバイト列を経由しない）。 */
export async function putToPresignedUrl(data: Blob, uploadUrl: string): Promise<void> {
  const uploadResp = await fetch(uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": data.type },
    body: data,
  });
  if (!uploadResp.ok) {
    throw new Error("ファイルのアップロードに失敗しました。時間をおいて再度お試しください");
  }
}

/** 署名付きアップロードURLの用途。省略は領収書。 */
type UploadPurpose = "fixed_asset" | "filing_receipt";

/** ファイルを署名付きURLでアップロードし、そのファイルIDを返す。画像はアップロード前に圧縮する。 */
export async function uploadViaPresignedUrl(file: File, purpose: UploadPurpose): Promise<string> {
  const data = await compressImageForUpload(file);
  const contentType = data.type;
  if (!isPresignContentType(contentType)) throw new Error("対応していないファイル形式です");
  const presign = await dataOf(sdk.presignUploadFile({ body: { contentType, purpose } }));
  await putToPresignedUrl(data, presign.uploadUrl);
  return presign.fileId;
}

const DOWNLOAD_URL_LIFETIME_MS = 30_000;

/**
 * サーバーが生成したファイルを保存する。リンクは文書に付けてから押し
 * （文書に無いリンクの click を無視するブラウザがある）、Blob の URL は保存が
 * 始まるのを待ってから失効させる（押した直後に失効させると保存に失敗するブラウザがある）。
 */
export async function saveBlob(pending: Promise<ApiResult<Blob>>, filename: string): Promise<void> {
  const blob = await dataOf(
    pending,
    "ファイルの取得に失敗しました。時間をおいて再度お試しください",
  );
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), DOWNLOAD_URL_LIFETIME_MS);
}
