/**
 * authOAuthStart.ts — OAuth ログインの開始（usecases）。
 * プロバイダの認可画面へリダイレクトする。リダイレクト応答のため、
 * 通常の Hono ハンドラとして登録する。
 */
import { Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { HTTPException } from "hono/http-exception";
import { issueChallenge } from "../lib/loginChallenge";
import { isSecureDeployment } from "../lib/publicUrl";
import {
  NATIVE_APP_RETURN_URL,
  OAUTH_APP_RETURN_COOKIE,
  OAUTH_STATE_COOKIE,
  OAUTH_STATE_TTL_MS,
  oauthConfigured,
  oauthProviders,
  providerFromParam,
  redirectUri,
} from "../services/auth/oauthFlow";

/** GET /api/auth/oauth/:provider/start — プロバイダの認可画面へリダイレクト。 */
export async function authOAuthStartHandler(c: Context): Promise<Response> {
  const provider = providerFromParam(c);
  if (!oauthConfigured(provider)) {
    throw new HTTPException(503, { message: "このログイン方法は設定されていません" });
  }
  const uri = redirectUri(provider);
  if (!uri) {
    throw new HTTPException(503, {
      message: "公開オリジン（ETAX_PUBLIC_URL）が設定されていません",
    });
  }
  const config = oauthProviders[provider];
  const state = issueChallenge(0, `oauth:${provider}`, OAUTH_STATE_TTL_MS);
  setCookie(c, OAUTH_STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: "Lax",
    path: "/api/auth/oauth",
    maxAge: OAUTH_STATE_TTL_MS / 1000,
    secure: isSecureDeployment(c),
  });
  // ネイティブアプリからの開始なら戻り先を Cookie に控え、通常 Web 開始時は
  // 古い Cookie が残っている場合だけ消す（無いときに削除ヘッダは出さない）。
  if (c.req.query("native_return") === NATIVE_APP_RETURN_URL) {
    setCookie(c, OAUTH_APP_RETURN_COOKIE, "1", {
      httpOnly: true,
      sameSite: "Lax",
      path: "/api/auth/oauth",
      maxAge: OAUTH_STATE_TTL_MS / 1000,
      secure: isSecureDeployment(c),
    });
  } else if (getCookie(c, OAUTH_APP_RETURN_COOKIE) !== undefined) {
    deleteCookie(c, OAUTH_APP_RETURN_COOKIE, { path: "/api/auth/oauth" });
  }
  const params = new URLSearchParams({
    client_id: process.env[config.clientIdEnv] as string,
    redirect_uri: uri,
    response_type: "code",
    scope: config.scope,
    state,
  });
  return c.redirect(`${config.authorizeUrl}?${params.toString()}`);
}
