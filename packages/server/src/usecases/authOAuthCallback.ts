/**
 * authOAuthCallback.ts — OAuth ログインのコールバック（usecases）。
 * コードを交換してメールアドレスを引き、外部IDと結び付いたユーザーの
 * セッションを発行する。
 */
import { createRoute, RouteHandler } from "@hono/zod-openapi";
import { deleteCookie, getCookie } from "hono/cookie";
import { fetchOAuthProfile } from "../gateways/oauthGateway";
import { beginChallengeUse, burnChallenge, issueChallenge } from "../lib/loginChallenge";
import { findOrCreateOAuthUser } from "../repositories/userRepository";
import { issueSession } from "../services/auth/authSession";
import {
  NATIVE_APP_RETURN_URL,
  OAUTH_APP_RETURN_COOKIE,
  OAUTH_STATE_COOKIE,
  exchangeCode,
} from "../services/auth/oauthFlow";
import { requireDb } from "../lib/errors";
import { validationHook } from "../lib/validationHook";
import { OAuthCallbackQuerySchema, OAuthProviderParamSchema } from "../schemas/auth";
import { ErrorSchema } from "../schemas/common";

export const authOAuthCallbackRoute = createRoute({
  method: "get",
  path: "/api/auth/oauth/{provider}/callback",
  operationId: "authOAuthCallback",
  tags: ["Auth"],
  summary: "OAuth ログインのコールバック（コード交換とセッション発行）",
  request: { params: OAuthProviderParamSchema, query: OAuthCallbackQuerySchema },
  responses: {
    302: { description: "画面（ネイティブアプリからの開始ならアプリの戻り先）へリダイレクト" },
    404: {
      content: { "application/json": { schema: ErrorSchema } },
      description: "不明なプロバイダ",
    },
    503: {
      content: { "application/json": { schema: ErrorSchema } },
      description: "このログイン方法が未設定、または公開オリジン・DB が未設定",
    },
  },
});

/** 不明なプロバイダは 404 にする（パス以外の不備は無い）。 */
export const authOAuthCallbackValidationHook = validationHook(() => "不明なプロバイダです", 404);

/** GET /api/auth/oauth/:provider/callback — コード交換とセッション発行。 */
export const authOAuthCallbackHandler: RouteHandler<typeof authOAuthCallbackRoute> = async (c) => {
  const { provider } = c.req.valid("param");
  const db = requireDb();
  const query = c.req.valid("query");
  const code = query.code ?? "";
  const state = query.state ?? "";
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
};
