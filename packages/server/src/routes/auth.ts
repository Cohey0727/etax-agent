/**
 * auth.ts — 認証まわりのルート登録（routes）。
 */
import { OpenAPIHono } from "@hono/zod-openapi";
import { rateLimitMiddleware } from "../lib/rateLimit";
import { loginHandler, loginRoute } from "../usecases/authLogin";
import { logoutHandler, logoutRoute } from "../usecases/authLogout";
import { meHandler, meRoute } from "../usecases/authMe";
import { registerHandler, registerRoute } from "../usecases/authRegister";
import {
  claimInitialApiKeyHandler,
  claimInitialApiKeyRoute,
} from "../usecases/authClaimInitialApiKey";
import {
  dismissInitialApiKeyHandler,
  dismissInitialApiKeyRoute,
} from "../usecases/authDismissInitialApiKey";
import { createApiKeyHandler, createApiKeyRoute } from "../usecases/authCreateApiKey";
import { listApiKeysHandler, listApiKeysRoute } from "../usecases/authListApiKeys";
import { revokeApiKeyHandler, revokeApiKeyRoute } from "../usecases/authRevokeApiKey";
import { anonymousStartHandler, anonymousStartRoute } from "../usecases/authAnonymous";
import { linkAccountHandler, linkAccountRoute } from "../usecases/authLinkAccount";
import { getMcpInfoHandler, getMcpInfoRoute } from "../usecases/getMcpInfo";
import { authConfigHandler, authConfigRoute } from "../usecases/authConfig";
import {
  magicLinkConsumeHandler,
  magicLinkConsumeRoute,
} from "../usecases/authMagicLinkConsume";
import {
  magicLinkRequestHandler,
  magicLinkRequestRoute,
} from "../usecases/authMagicLinkRequest";
import { oauthCallbackHandler, oauthStartHandler } from "../usecases/authOAuth";
import { verifyEmailHandler, verifyEmailRoute } from "../usecases/authVerifyEmail";
import { loginTotpHandler, loginTotpRoute } from "../usecases/authLoginTotp";
import { totpDisableHandler, totpDisableRoute } from "../usecases/authTotpDisable";
import { totpEnableHandler, totpEnableRoute } from "../usecases/authTotpEnable";
import { totpSetupHandler, totpSetupRoute } from "../usecases/authTotpSetup";

const app = new OpenAPIHono();
// 認証系の総当たり・濫用対策。IP 単位の固定ウィンドウ制限。
app.use("/api/auth/login", rateLimitMiddleware("login", 30, 5 * 60 * 1000));
app.use("/api/auth/login/totp", rateLimitMiddleware("login-totp", 30, 5 * 60 * 1000));
app.use("/api/auth/register", rateLimitMiddleware("register", 20, 60 * 60 * 1000));
app.use("/api/auth/anonymous", rateLimitMiddleware("anonymous", 20, 60 * 60 * 1000));
app.use("/api/auth/link", rateLimitMiddleware("link", 20, 60 * 60 * 1000));
app.use("/api/auth/magic-link", rateLimitMiddleware("magic-link", 10, 10 * 60 * 1000));
app.use("/api/auth/magic-link/consume", rateLimitMiddleware("magic-consume", 30, 5 * 60 * 1000));
app.use("/api/auth/verify-email", rateLimitMiddleware("verify-email", 30, 5 * 60 * 1000));
app.use("/api/auth/totp/*", rateLimitMiddleware("totp", 30, 5 * 60 * 1000));
app.use("/api/auth/oauth/*", rateLimitMiddleware("oauth", 60, 5 * 60 * 1000));
app.openapi(registerRoute, registerHandler);
app.openapi(anonymousStartRoute, anonymousStartHandler);
app.openapi(linkAccountRoute, linkAccountHandler);
app.openapi(loginRoute, loginHandler);
app.openapi(logoutRoute, logoutHandler);
app.openapi(meRoute, meHandler);
app.openapi(authConfigRoute, authConfigHandler);
app.openapi(loginTotpRoute, loginTotpHandler);
app.openapi(totpSetupRoute, totpSetupHandler);
app.openapi(totpEnableRoute, totpEnableHandler);
app.openapi(totpDisableRoute, totpDisableHandler);
app.openapi(magicLinkRequestRoute, magicLinkRequestHandler);
app.openapi(magicLinkConsumeRoute, magicLinkConsumeHandler);
app.openapi(verifyEmailRoute, verifyEmailHandler);
app.get("/api/auth/oauth/:provider/start", oauthStartHandler);
app.get("/api/auth/oauth/:provider/callback", oauthCallbackHandler);
app.openapi(claimInitialApiKeyRoute, claimInitialApiKeyHandler);
app.openapi(dismissInitialApiKeyRoute, dismissInitialApiKeyHandler);
app.openapi(createApiKeyRoute, createApiKeyHandler);
app.openapi(listApiKeysRoute, listApiKeysHandler);
app.openapi(revokeApiKeyRoute, revokeApiKeyHandler);
app.openapi(getMcpInfoRoute, getMcpInfoHandler);

export default app;
