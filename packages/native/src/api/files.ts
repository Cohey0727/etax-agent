/**
 * files.ts — ファイルのアップロード（署名付きURL経由）と、
 * 生成ファイル（二進データ・Base64）の保存＋共有シート表示。
 */
import * as sdk from "@etax/api-client";
import { PresignUploadFileRequest, UploadableImageMimeType } from "@etax/api-client";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { API_URL } from "../config";
import { absoluteApiUrl, ApiError, ApiResult, dataOf, rawFetch } from "./client";
import { currentSessionToken } from "./session";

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

/** 端末上のファイル（file:// URI）のバイト列を読む。 */
export async function readLocalFileBytes(uri: string): Promise<Uint8Array<ArrayBuffer>> {
  const file = new File(uri);
  return file.bytes();
}

/**
 * 署名付きURLでストレージへ直接アップロードし、ファイルIDを返す。
 * APIサーバーはバイト列を経由しない。
 */
export async function uploadViaPresignedUrl(
  bytes: Uint8Array<ArrayBuffer>,
  contentType: PresignUploadFileRequest["contentType"],
  purpose?: PresignUploadFileRequest["purpose"],
): Promise<string> {
  const presign = await dataOf(
    sdk.presignUploadFile({ body: { contentType, ...(purpose ? { purpose } : {}) } }),
  );
  // ストレージが同一オリジン配信のとき uploadUrl は相対パスで返る。
  // その場合は API オリジンへ解決し、認証ヘッダも付ける（外部ストレージの
  // 署名付きURLには付けない）。
  const uploadUrl = absoluteApiUrl(presign.uploadUrl);
  const headers: Record<string, string> = { "Content-Type": contentType };
  if (uploadUrl.startsWith(`${API_URL}/`)) {
    const token = currentSessionToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }
  const resp = await rawFetch(uploadUrl, {
    method: "PUT",
    headers,
    body: bytes,
  });
  if (!resp.ok) {
    throw new ApiError(resp.status, `ファイルのアップロードに失敗しました (HTTP ${resp.status})`);
  }
  return presign.fileId;
}

/**
 * サーバーが返した画像URLから Image の source を作る。API が同一オリジンで
 * 配信する画像は絶対URLへ解決し、認証ヘッダを付ける。外部ストレージの
 * 署名付きURLはそのまま使う。
 */
export function imageSource(url: string): { uri: string; headers?: Record<string, string> } {
  const uri = absoluteApiUrl(url);
  if (uri.startsWith(`${API_URL}/`)) {
    const token = currentSessionToken();
    if (token) return { uri, headers: { Authorization: `Bearer ${token}` } };
  }
  return { uri };
}

const BASE64_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

/** バイト列を Base64 文字列へ変換する（画像・添付を JSON で送る用）。 */
export function encodeBase64(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i] ?? 0;
    const b = bytes[i + 1] ?? 0;
    const c = bytes[i + 2] ?? 0;
    out += BASE64_CHARS[a >> 2];
    out += BASE64_CHARS[((a & 3) << 4) | (b >> 4)];
    out += i + 1 < bytes.length ? BASE64_CHARS[((b & 15) << 2) | (c >> 6)] : "=";
    out += i + 2 < bytes.length ? BASE64_CHARS[c & 63] : "=";
  }
  return out;
}

/** Base64文字列をバイト列へ変換する（PDF等の生成物保存用）。 */
export function decodeBase64(base64: string): Uint8Array {
  const clean = base64.replace(/[^A-Za-z0-9+/=]/g, "");
  const out: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (const ch of clean) {
    if (ch === "=") break;
    const value = BASE64_CHARS.indexOf(ch);
    if (value < 0) continue;
    buffer = (buffer << 6) | value;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out.push((buffer >> bits) & 0xff);
    }
  }
  return new Uint8Array(out);
}

/** バイト列をキャッシュ領域へファイルとして書き出す。 */
export function saveBytesToCacheFile(filename: string, bytes: Uint8Array): File {
  const file = new File(Paths.cache, filename);
  if (file.exists) file.delete();
  file.create();
  file.write(bytes);
  return file;
}

/** Base64の生成物（PDF等）をファイルに保存する。 */
export function saveBase64ToCacheFile(filename: string, base64: string): File {
  return saveBytesToCacheFile(filename, decodeBase64(base64));
}

/** テキスト（XTX等）をファイルに保存する。 */
export function saveTextToCacheFile(filename: string, text: string): File {
  const file = new File(Paths.cache, filename);
  if (file.exists) file.delete();
  file.create();
  file.write(text);
  return file;
}

/** 保存したファイルを共有シートで開く（保存・送信先の選択は利用者）。 */
export async function shareFile(file: File, mimeType: string): Promise<void> {
  const available = await Sharing.isAvailableAsync();
  if (!available) throw new Error("この端末では共有が使えません");
  await Sharing.shareAsync(file.uri, { mimeType, dialogTitle: file.name });
}

/** APIの二進応答（PDF等、parseAs: "arrayBuffer" で受けたもの）をファイルに保存する。 */
export async function saveApiFile(
  pending: Promise<ApiResult<unknown>>,
  filename: string,
): Promise<File> {
  const data = await dataOf(pending);
  if (!(data instanceof ArrayBuffer)) throw new ApiError(0, "ファイルを取得できませんでした");
  return saveBytesToCacheFile(filename, new Uint8Array(data));
}
