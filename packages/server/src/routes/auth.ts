/**
 * auth.ts — 認証まわりのルート登録（routes）。
 */
import { OpenAPIHono } from "@hono/zod-openapi";
import { rateLimitMiddleware } from "../lib/rateLimit";
import { authLoginHandler, authLoginRoute } from "../usecases/authLogin";
import { authLogoutHandler, authLogoutRoute } from "../usecases/authLogout";
import { authMeHandler, authMeRoute } from "../usecases/authMe";
import {
  authRegisterHandler,
  authRegisterRoute,
  authRegisterValidationHook,
} from "../usecases/authRegister";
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
  authPasswordResetConsumeHandler,
  authPasswordResetConsumeRoute,
} from "../usecases/authPasswordResetConsume";
import {
  authPasswordResetRequestHandler,
  authPasswordResetRequestRoute,
} from "../usecases/authPasswordResetRequest";
import {
  authMagicLinkRequestHandler,
  authMagicLinkRequestRoute,
} from "../usecases/authMagicLinkRequest";
import {
  authOAuthCallbackHandler,
  authOAuthCallbackRoute,
  authOAuthCallbackValidationHook,
} from "../usecases/authOAuthCallback";
import {
  authOAuthStartHandler,
  authOAuthStartRoute,
  authOAuthStartValidationHook,
} from "../usecases/authOAuthStart";
import { authVerifyEmailHandler, authVerifyEmailRoute } from "../usecases/authVerifyEmail";
import { authLoginTotpHandler, authLoginTotpRoute } from "../usecases/authLoginTotp";
import { authTotpDisableHandler, authTotpDisableRoute } from "../usecases/authTotpDisable";
import { authTotpEnableHandler, authTotpEnableRoute } from "../usecases/authTotpEnable";
import { authTotpSetupHandler, authTotpSetupRoute } from "../usecases/authTotpSetup";

/** ログイン・確認・TOTP など、繰り返し試せる操作の集計期間と上限回数。 */
const ATTEMPT_WINDOW_MS = 5 * 60 * 1000;
const ATTEMPT_LIMIT = 30;
/** アカウントを作る操作（登録・匿名開始・連携）の集計期間と上限回数。 */
const ACCOUNT_CREATION_WINDOW_MS = 60 * 60 * 1000;
const ACCOUNT_CREATION_LIMIT = 20;
/** ログインリンクのメール送信の集計期間と上限回数。 */
const MAGIC_LINK_WINDOW_MS = 10 * 60 * 1000;
const MAGIC_LINK_LIMIT = 10;
/** OAuth の開始・コールバックの上限回数（集計期間は ATTEMPT_WINDOW_MS）。 */
const OAUTH_LIMIT = 60;

const app = new OpenAPIHono();
// 認証系の総当たり・濫用対策。IP 単位の固定ウィンドウ制限。
app.use("/api/auth/login", rateLimitMiddleware("login", ATTEMPT_LIMIT, ATTEMPT_WINDOW_MS));
app.use(
  "/api/auth/login/totp",
  rateLimitMiddleware("login-totp", ATTEMPT_LIMIT, ATTEMPT_WINDOW_MS),
);
app.use(
  "/api/auth/register",
  rateLimitMiddleware("register", ACCOUNT_CREATION_LIMIT, ACCOUNT_CREATION_WINDOW_MS),
);
app.use(
  "/api/auth/anonymous",
  rateLimitMiddleware("anonymous", ACCOUNT_CREATION_LIMIT, ACCOUNT_CREATION_WINDOW_MS),
);
app.use(
  "/api/auth/link",
  rateLimitMiddleware("link", ACCOUNT_CREATION_LIMIT, ACCOUNT_CREATION_WINDOW_MS),
);
app.use(
  "/api/auth/magic-link",
  rateLimitMiddleware("magic-link", MAGIC_LINK_LIMIT, MAGIC_LINK_WINDOW_MS),
);
app.use(
  "/api/auth/magic-link/consume",
  rateLimitMiddleware("magic-consume", ATTEMPT_LIMIT, ATTEMPT_WINDOW_MS),
);
app.use(
  "/api/auth/password-reset",
  rateLimitMiddleware("password-reset", MAGIC_LINK_LIMIT, MAGIC_LINK_WINDOW_MS),
);
app.use(
  "/api/auth/password-reset/consume",
  rateLimitMiddleware("password-reset-consume", ATTEMPT_LIMIT, ATTEMPT_WINDOW_MS),
);
app.use(
  "/api/auth/verify-email",
  rateLimitMiddleware("verify-email", ATTEMPT_LIMIT, ATTEMPT_WINDOW_MS),
);
app.use("/api/auth/totp/*", rateLimitMiddleware("totp", ATTEMPT_LIMIT, ATTEMPT_WINDOW_MS));
app.use("/api/auth/oauth/*", rateLimitMiddleware("oauth", OAUTH_LIMIT, ATTEMPT_WINDOW_MS));
app.openapi(authRegisterRoute, authRegisterHandler, authRegisterValidationHook);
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
app.openapi(authPasswordResetRequestRoute, authPasswordResetRequestHandler);
app.openapi(authPasswordResetConsumeRoute, authPasswordResetConsumeHandler);
app.openapi(authVerifyEmailRoute, authVerifyEmailHandler);
app.openapi(authOAuthStartRoute, authOAuthStartHandler, authOAuthStartValidationHook);
app.openapi(authOAuthCallbackRoute, authOAuthCallbackHandler, authOAuthCallbackValidationHook);
app.openapi(authClaimInitialApiKeyRoute, authClaimInitialApiKeyHandler);
app.openapi(authDismissInitialApiKeyRoute, authDismissInitialApiKeyHandler);
app.openapi(authCreateApiKeyRoute, authCreateApiKeyHandler);
app.openapi(authListApiKeysRoute, authListApiKeysHandler);
app.openapi(authRevokeApiKeyRoute, authRevokeApiKeyHandler);
app.openapi(getMcpInfoRoute, getMcpInfoHandler);

export default app;
