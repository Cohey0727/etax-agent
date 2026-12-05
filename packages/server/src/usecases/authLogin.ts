/**
 * authLogin.ts — パスワードログイン（usecases）。
 * TOTP が有効なユーザーは、コード検証が済むまでセッションを発行せず
 * 短期チャレンジを返す。セッショントークンはレスポンス JSON と
 * httpOnly Cookie の両方で返す（issueSession が担う）。
 */
import { createRoute, RouteHandler } from "@hono/zod-openapi";
import { HTTPException } from "hono/http-exception";
import { issueChallenge } from "../lib/loginChallenge";
import { enforceAccountRateLimit } from "../lib/rateLimit";
import { authRequired } from "../lib/tenantContext";
import { getUserByEmail, verifyUserPassword } from "../repositories/userRepository";
import {
  AuthSessionResponseSchema,
  LoginRequestSchema,
  TotpChallengeResponseSchema,
} from "../schemas/auth";
import { issueSession } from "../services/auth/authSession";
import { requireDb } from "../lib/errors";

/** 同じメールアドレスへのログイン試行の上限（接続元 IP を変えた総当たりを止める）。 */
const ACCOUNT_LOGIN_LIMIT = 10;
const ACCOUNT_LOGIN_WINDOW_MS = 5 * 60 * 1000;

export const authLoginRoute = createRoute({
  method: "post",
  path: "/api/auth/login",
  operationId: "authLogin",
  tags: ["Auth"],
  summary: "メールアドレスとパスワードでログイン",
  request: {
    body: { content: { "application/json": { schema: LoginRequestSchema } }, required: true },
  },
  responses: {
    200: {
      content: {
        "application/json": {
          schema: AuthSessionResponseSchema.or(TotpChallengeResponseSchema),
        },
      },
      description: "ログインした（TOTP 有効時はチャレンジを返す）",
    },
  },
});

export const authLoginHandler: RouteHandler<typeof authLoginRoute> = async (c) => {
  const db = requireDb();
  const body = (await c.req.json().catch(() => null)) as {
    email?: unknown;
    password?: unknown;
  } | null;
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  if (email) {
    enforceAccountRateLimit(`login-account:${email}`, ACCOUNT_LOGIN_LIMIT, ACCOUNT_LOGIN_WINDOW_MS);
  }
  const user = email ? await getUserByEmail(db, email) : undefined;
  if (!(await verifyUserPassword(user, password)) || !user) {
    throw new HTTPException(401, { message: "メールアドレスまたはパスワードが違います" });
  }
  // SaaS 運用では、メール確認が済んでいないパスワードアカウントに
  // ログインさせない（未確認の先行登録を有効化させない）。
  if (authRequired() && user.passwordHash && !user.emailVerified) {
    throw new HTTPException(403, {
      message:
        "メールアドレスの確認が完了していません。登録時に送った確認メールのリンクを開いてください",
    });
  }
  // TOTP が有効なユーザーは、コード検証が済むまでセッションを発行しない
  if (user.totpEnabled) {
    return c.json({
      totp_required: true as const,
      challenge: issueChallenge(user.id, "totp-login"),
    });
  }
  const token = await issueSession(c, db, user.id);
  return c.json({
    user: {
      id: user.id,
      email: user.email,
      totp_enabled: user.totpEnabled,
      anonymous: user.isAnonymous,
    },
    token,
  });
};
