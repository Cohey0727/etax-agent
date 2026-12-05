/**
 * authSession.ts — リクエストからセッション/APIキーを解決する共通処理（services/auth）。
 *
 * Authorization: Bearer <token>（セッショントークン、または etax_ で始まる
 * API キー）と Cookie（etax_session）の両方を受ける。MCP クライアントは
 * API キーを Bearer で送る想定。
 */
import { Context } from "hono";
import { getCookie, setCookie } from "hono/cookie";
import { HTTPException } from "hono/http-exception";
import { Db, getDb } from "../../lib/db";
import { isSecureDeployment } from "../../lib/publicUrl";
import {
  createSession,
  getUserById,
  resolveApiKeyRow,
  resolveSessionUserId,
} from "../../repositories/userRepository";
import { ApiKeyScope } from "../../repositories/schema";

export const SESSION_COOKIE = "etax_session";

/** 認証 API が使う DB。未設定なら 503。 */
export function requireAuthDb(): Db {
  const db = getDb();
  if (!db) throw new HTTPException(503, { message: "データベースが設定されていません" });
  return db;
}

/** セッションを発行し、httpOnly Cookie とレスポンス用トークンを返す。 */
export async function issueSession(c: Context, db: Db, userId: number): Promise<string> {
  const token = await createSession(db, userId);
  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "Lax",
    path: "/",
    maxAge: 30 * 24 * 60 * 60,
    // https 配備では Secure を付ける（平文 http へ Cookie を送らない）
    secure: isSecureDeployment(c),
  });
  return token;
}

/** リクエストの資格情報の種類。API キーは外部エージェント向けで、使える操作が狭い。 */
export type CredentialKind = "session" | "apiKey";

export interface RequestCredential {
  userId: number;
  kind: CredentialKind;
  /** 匿名ユーザーか（無料プランの制約判定に使う）。 */
  anonymous: boolean;
  /** API キーの MCP スコープ（read / write）。未指定のキーは null、セッションは undefined。 */
  apiKeyScope?: ApiKeyScope | null;
}

/** リクエストの資格情報からユーザーIDと資格情報の種類を解決する。無ければ undefined。 */
export async function resolveRequestCredential(
  db: Db,
  c: Context,
): Promise<RequestCredential | undefined> {
  const authorization = c.req.header("Authorization");
  const bearer = authorization?.startsWith("Bearer ")
    ? authorization.slice("Bearer ".length).trim()
    : undefined;
  const token = bearer ?? getCookie(c, SESSION_COOKIE);
  if (!token) return undefined;
  const kind: CredentialKind = token.startsWith("etax_") ? "apiKey" : "session";
  let userId: number | undefined;
  let apiKeyScope: ApiKeyScope | null | undefined;
  if (kind === "apiKey") {
    const row = await resolveApiKeyRow(db, token);
    userId = row?.userId;
    apiKeyScope = row?.scope ?? null;
  } else {
    userId = await resolveSessionUserId(db, token);
  }
  if (userId === undefined) return undefined;
  const user = await getUserById(db, userId);
  return { userId, kind, anonymous: user?.isAnonymous ?? false, apiKeyScope };
}

/**
 * セッション（画面からのログイン）でだけ許す操作か。API キーの発行・失効と
 * 2段階認証の設定は、漏れたキーで無期限のキーを作ったり 2FA を外したり
 * できないよう、API キーでは受け付けない。アカウント連携も、漏れたキーで
 * アカウントに資格情報を付けられないようセッションだけに限る。
 */
export function requiresSessionCredential(path: string): boolean {
  return (
    path === "/api/auth/api-keys" ||
    path.startsWith("/api/auth/api-keys/") ||
    path.startsWith("/api/auth/totp/") ||
    path === "/api/auth/link" ||
    path === "/api/billing/checkout"
  );
}

/** 読み取り専用（read）の API キーでも許可する読み取り系 POST エンドポイント（MCP_READ_TOOLS と対応）。 */
const apiKeyReadPostPaths: ReadonlySet<string> = new Set([
  "/api/calc/aggregate",
  "/api/calc/consumption",
  "/api/calc/income-tax",
  "/api/calc/amend",
  "/api/calc/trial-balance",
  "/api/classify/account",
  "/api/classify/batch",
  "/api/etax/export-xtx",
  "/api/etax/export-consumption-xtx",
  "/api/etax/export-return-pdf",
  "/api/etax/export-domicile-pdf",
  "/api/etax/export-opening-notice-pdf",
  "/api/etax/export-blue-return-pdf",
  "/api/settings/agent/test",
  "/api/settings/systemone/test",
]);

const readOnlyHttpMethods: ReadonlySet<string> = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * API キーのスコープに基づく REST API（/api/*）のアクセス可否を判定する。
 * 許可する場合は null、拒否する場合は理由文言を返す。
 * MCP 側の権限境界（read / write / none）と一致させ、REST 経由の迂回を防ぐ。
 */
export function apiKeyRestDenialReason(
  scope: ApiKeyScope | null | undefined,
  method: string,
  path: string,
): string | null {
  if (scope === "write") return null;
  if (scope === null || scope === undefined) {
    return (
      "この API キーには操作範囲（スコープ）が指定されていないため、API の操作は許可されていません。" +
      "設定画面でスコープを指定した API キーを発行し直してください"
    );
  }
  const upperMethod = method.toUpperCase();
  if (readOnlyHttpMethods.has(upperMethod)) return null;
  if (upperMethod === "POST" && apiKeyReadPostPaths.has(path)) return null;
  return (
    "この操作は書き込み操作のため、読み取り専用（read）の API キーでは実行できません。" +
    "書き込みには write スコープの API キーを使ってください"
  );
}

/** リクエストのセッショントークン（ログアウト用）。 */
export function requestSessionToken(c: Context): string | undefined {
  const authorization = c.req.header("Authorization");
  if (authorization?.startsWith("Bearer ")) {
    const token = authorization.slice("Bearer ".length).trim();
    if (!token.startsWith("etax_")) return token;
  }
  return getCookie(c, SESSION_COOKIE);
}
