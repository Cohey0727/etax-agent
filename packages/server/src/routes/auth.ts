/**
 * auth.ts — 認証まわりのルート登録（routes）。
 */
import { OpenAPIHono } from "@hono/zod-openapi";
import { rateLimitMiddleware } from "../lib/rateLimit";
import { authLoginHandler, authLoginRoute } from "../usecases/authLogin";
import { authLogoutHandler, authLogoutRoute } from "../usecases/authLogout";
import { authMeHandler, authMeRoute } from "../usecases/authMe";
import { authRegisterHandler, authRegisterRoute } from "../usecases/authRegister";
import {
  authClaimInitialApiKeyHandler,
  authClaimInitialApiKeyRoute,
} from "../usecases/authClaimInitialApiKey";
import {
  authDismissInitialApiKeyHandler,
  authDismissInitialApiKeyRoute,
} from "../usecases/authDismissInitialApiKey";
import { authCreateApiKeyHandler, authCreateApiKeyRoute } from "../usecases/authCreateApiKey";
import { authListApiKeysHandler, authListApiKeysRoute } from "../usecases/authListApiKeys";
import { authRevokeApiKeyHandler, authRevokeApiKeyRoute } from "../usecases/authRevokeApiKey";
import { authAnonymousHandler, authAnonymousRoute } from "../usecases/authAnonymous";
import { authLinkAccountHandler, authLinkAccountRoute } from "../usecases/authLinkAccount";
import { getMcpInfoHandler, getMcpInfoRoute } from "../usecases/getMcpInfo";
import { authConfigHandler, authConfigRoute } from "../usecases/authConfig";
import {
  authMagicLinkConsumeHandler,
  authMagicLinkConsumeRoute,
} from "../usecases/authMagicLinkConsume";
import {
  authMagicLinkRequestHandler,
  authMagicLinkRequestRoute,
} from "../usecases/authMagicLinkRequest";
import { authOAuthCallbackHandler } from "../usecases/authOAuthCallback";
import { authOAuthStartHandler } from "../usecases/authOAuthStart";
import { authVerifyEmailHandler, authVerifyEmailRoute } from "../usecases/authVerifyEmail";
import { authLoginTotpHandler, authLoginTotpRoute } from "../usecases/authLoginTotp";
import { authTotpDisableHandler, authTotpDisableRoute } from "../usecases/authTotpDisable";
import { authTotpEnableHandler, authTotpEnableRoute } from "../usecases/authTotpEnable";
import { authTotpSetupHandler, authTotpSetupRoute } from "../usecases/authTotpSetup";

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
app.openapi(authRegisterRoute, authRegisterHandler);
app.openapi(authAnonymousRoute, authAnonymousHandler);
app.openapi(authLinkAccountRoute, authLinkAccountHandler);
app.openapi(authLoginRoute, authLoginHandler);
app.openapi(authLogoutRoute, authLogoutHandler);
app.openapi(authMeRoute, authMeHandler);
app.openapi(authConfigRoute, authConfigHandler);
app.openapi(authLoginTotpRoute, authLoginTotpHandler);
app.openapi(authTotpSetupRoute, authTotpSetupHandler);
app.openapi(authTotpEnableRoute, authTotpEnableHandler);
app.openapi(authTotpDisableRoute, authTotpDisableHandler);
app.openapi(authMagicLinkRequestRoute, authMagicLinkRequestHandler);
app.openapi(authMagicLinkConsumeRoute, authMagicLinkConsumeHandler);
app.openapi(authVerifyEmailRoute, authVerifyEmailHandler);
app.get("/api/auth/oauth/:provider/start", authOAuthStartHandler);
app.get("/api/auth/oauth/:provider/callback", authOAuthCallbackHandler);
app.openapi(authClaimInitialApiKeyRoute, authClaimInitialApiKeyHandler);
app.openapi(authDismissInitialApiKeyRoute, authDismissInitialApiKeyHandler);
app.openapi(authCreateApiKeyRoute, authCreateApiKeyHandler);
app.openapi(authListApiKeysRoute, authListApiKeysHandler);
app.openapi(authRevokeApiKeyRoute, authRevokeApiKeyHandler);
app.openapi(getMcpInfoRoute, getMcpInfoHandler);

export default app;
