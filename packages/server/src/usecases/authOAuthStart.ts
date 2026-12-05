/**
 * authOAuthStart.ts — OAuth ログインの開始（usecases）。
 * プロバイダの認可画面へリダイレクトする。
 */
import { createRoute, RouteHandler } from "@hono/zod-openapi";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { HTTPException } from "hono/http-exception";
import { validationHook } from "../lib/validationHook";
import { ErrorSchema } from "../schemas/common";
import { OAuthProviderParamSchema, OAuthStartQuerySchema } from "../schemas/auth";
import { issueChallenge } from "../lib/loginChallenge";
import { isSecureDeployment } from "../lib/publicUrl";
import {
  NATIVE_APP_RETURN_URL,
  OAUTH_APP_RETURN_COOKIE,
  OAUTH_STATE_COOKIE,
  OAUTH_STATE_TTL_MS,
  oauthConfigured,
  oauthProviders,
  redirectUri,
} from "../services/auth/oauthFlow";

export const authOAuthStartRoute = createRoute({
  method: "get",
  path: "/api/auth/oauth/{provider}/start",
  operationId: "authOAuthStart",
  tags: ["Auth"],
  summary: "OAuth ログインを開始（プロバイダの認可画面へリダイレクト）",
  request: { params: OAuthProviderParamSchema, query: OAuthStartQuerySchema },
  responses: {
    302: { description: "プロバイダの認可画面へリダイレクト" },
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
export const authOAuthStartValidationHook = validationHook(() => "不明なプロバイダです", 404);

/** GET /api/auth/oauth/:provider/start — プロバイダの認可画面へリダイレクト。 */
export const authOAuthStartHandler: RouteHandler<typeof authOAuthStartRoute> = async (c) => {
  const { provider } = c.req.valid("param");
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
  if (c.req.valid("query").native_return === NATIVE_APP_RETURN_URL) {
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
};
