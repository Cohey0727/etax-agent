/**
 * authOAuthCallback.ts — OAuth ログインのコールバック（usecases）。
 * コードを交換してメールアドレスを引き、外部IDと結び付いたユーザーの
 * セッションを発行する。リダイレクト応答のため、通常の Hono ハンドラとして登録する。
 */
import { Context } from "hono";
import { deleteCookie, getCookie } from "hono/cookie";
import { HTTPException } from "hono/http-exception";
import { fetchOAuthProfile } from "../gateways/oauthGateway";
import { getDb } from "../lib/db";
import { beginChallengeUse, burnChallenge, issueChallenge } from "../lib/loginChallenge";
import { findOrCreateOAuthUser } from "../repositories/userRepository";
import { issueSession } from "../services/auth/authSession";
import {
  NATIVE_APP_RETURN_URL,
  OAUTH_APP_RETURN_COOKIE,
  OAUTH_STATE_COOKIE,
  exchangeCode,
  providerFromParam,
} from "../services/auth/oauthFlow";

/** GET /api/auth/oauth/:provider/callback — コード交換とセッション発行。 */
export async function authOAuthCallbackHandler(c: Context): Promise<Response> {
  const provider = providerFromParam(c);
  const db = getDb();
  if (!db) throw new HTTPException(503, { message: "データベースが設定されていません" });
  const code = c.req.query("code") ?? "";
  const state = c.req.query("state") ?? "";
  // state は開始したブラウザの Cookie と一致し、かつ単回使用であること
  // （ログイン CSRF と state 再利用の防止）。
  const stateCookie = getCookie(c, OAUTH_STATE_COOKIE);
  deleteCookie(c, OAUTH_STATE_COOKIE, { path: "/api/auth/oauth" });
  // ネイティブアプリからのフローなら、結果はアプリの戻り先へ返す。
  const appReturn = getCookie(c, OAUTH_APP_RETURN_COOKIE) === "1" ? NATIVE_APP_RETURN_URL : null;
  deleteCookie(c, OAUTH_APP_RETURN_COOKIE, { path: "/api/auth/oauth" });
  const finish = (params: Record<string, string>): Response => {
    const query = new URLSearchParams(params).toString();
    if (appReturn) return c.redirect(query ? `${appReturn}?${query}` : appReturn);
    return c.redirect(query ? `/?${query}` : "/");
  };
  if (
    !code ||
    !state ||
    stateCookie !== state ||
    beginChallengeUse(state, `oauth:${provider}`) === undefined
  ) {
    return finish({ auth_error: "oauth_state" });
  }
  burnChallenge(state, `oauth:${provider}`);
  try {
    const accessToken = await exchangeCode(provider, code);
    const profile = await fetchOAuthProfile(provider, accessToken);
    const user = await findOrCreateOAuthUser(db, provider, profile.providerUserId, profile.email);
    // TOTP 有効なユーザーは OAuth でも2段階目を必須にする（2FA 迂回防止）。
    // セッションは発行せず、チャレンジを画面へ渡してコード入力を求める。
    if (user.totpEnabled) {
      const challenge = issueChallenge(user.id, "totp-login");
      return finish({ totp_challenge: challenge });
    }
    const token = await issueSession(c, db, user.id);
    // アプリへはセッショントークンそのものを渡す（アプリは Bearer で使う）。
    return appReturn ? finish({ token }) : finish({});
  } catch {
    return finish({ auth_error: "oauth_failed" });
  }
}
