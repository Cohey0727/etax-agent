/**
 * client.ts — サーバー API の呼び出しの共通設定と、生成した API 関数の結果の取り出し。
 *
 * 呼び出しはすべて OpenAPI から生成した @etax/api-client の関数で行う（パスや
 * リクエストの形は手書きしない）。ここでは呼び出し先・認証（セッション
 * トークンを Authorization: Bearer で送る）・期限・401 の扱いを設定し、
 * エラーはサーバーの error 文言を持つ ApiError として投げる。
 */
import { client } from "@etax/api-client/client";
import { API_URL } from "../config";
import { clearSessionToken, currentSessionToken } from "./session";

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/**
 * 応答を待つ上限（ミリ秒）。Android の fetch は既定で期限が無く、応答しない
 * サーバーを無期限に待つため、すべての呼び出しに期限を付ける。
 */
const DEFAULT_TIMEOUT_MS = 30_000;
/** AI の判定・解析やファイルの送受信など、時間のかかる呼び出しの期限。 */
const LONG_TIMEOUT_MS = 180_000;

/** 期限で中断する signal。 */
function timeoutSignal(timeoutMs: number): AbortSignal {
  const controller = new AbortController();
  setTimeout(() => controller.abort(), timeoutMs);
  return controller.signal;
}

/** 呼び出しのオプションの meta（解決済みオプションの型には無いが、そのまま渡ってくる）。 */
function metaOf(options: object): Record<string, unknown> {
  const meta: unknown = Reflect.get(options, "meta");
  return typeof meta === "object" && meta !== null ? { ...meta } : {};
}

/** 時間のかかる呼び出しに付けるオプション。 */
export const longRequest = { meta: { timeoutMs: LONG_TIMEOUT_MS } };

/** 認証ヘッダを付けない呼び出し（ログイン前の公開 API）に付けるオプション。 */
export const anonymousRequest = { meta: { anonymous: true } };

client.setConfig({ baseUrl: API_URL });

client.interceptors.request.use((request, options) => {
  const meta = metaOf(options);
  const timeoutMs = typeof meta.timeoutMs === "number" ? meta.timeoutMs : DEFAULT_TIMEOUT_MS;
  const timed = new Request(request, { signal: timeoutSignal(timeoutMs) });
  const token = currentSessionToken();
  if (token && meta.anonymous !== true) timed.headers.set("Authorization", `Bearer ${token}`);
  return timed;
});

// 送ったトークンが拒否されたらセッションは失効している。購読者（AuthContext）へ
// 知らせてログイン画面へ戻す。待つ間に別のトークンへ替わっていたら消さない。
client.interceptors.response.use(async (response, request) => {
  const token = currentSessionToken();
  if (
    response.status === 401 &&
    token &&
    request.headers.get("Authorization") === `Bearer ${token}`
  ) {
    await clearSessionToken();
  }
  return response;
});

/** 生成した API 関数の結果（成功ならデータ、失敗ならエラー応答の中身）。 */
export interface ApiResult<T> {
  data?: T;
  error?: unknown;
  request?: Request;
  response?: Response;
}

/** エラー応答（{ error: string }）の文言。無ければ undefined。 */
function errorMessageOf(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null || !("error" in error)) return undefined;
  return typeof error.error === "string" ? error.error : undefined;
}

/** 結果のデータを取り出す。失敗は ApiError で投げる。 */
export async function dataOf<T>(pending: Promise<ApiResult<T>>): Promise<T> {
  const { data, error, request, response } = await pending;
  if (response?.ok && data !== undefined) return data;
  // 応答が無いのは通信自体の失敗（期限切れ・接続不可）
  if (!response) {
    throw new ApiError(
      0,
      request?.signal.aborted
        ? "サーバーからの応答がありませんでした"
        : "ネットワークに接続できませんでした",
    );
  }
  const status = response.status;
  throw new ApiError(status, errorMessageOf(error) ?? `HTTP ${status}`);
}

/**
 * 失敗時に null を返す呼び出し（DB 未接続などで「取得できない」ことが
 * 正常系に含まれる取得系 API 用）。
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

/** 絶対URLへの生リクエスト（署名付きアップロードURLなど、API 外の宛先用）。 */
export async function rawFetch(
  url: string,
  init: { method: string; headers?: Record<string, string>; body?: BodyInit },
): Promise<Response> {
  const signal = timeoutSignal(LONG_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal });
  } catch {
    throw new ApiError(
      0,
      signal.aborted ? "サーバーからの応答がありませんでした" : "ネットワークに接続できませんでした",
    );
  }
}

/**
 * サーバーが返したURLを絶対URLへ解決する。ストレージが同一オリジン配信の
 * ときは相対パスで返るため、API のオリジンを補う。絶対URLはそのまま返す。
 */
export function absoluteApiUrl(url: string): string {
  if (/^https?:\/\//.test(url)) return url;
  return `${API_URL}${url.startsWith("/") ? "" : "/"}${url}`;
}
