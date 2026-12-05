/**
 * authLoginTotp.ts — ログインの2段階目（TOTP コード検証）（usecases）。
 * パスワード確認後に返した短期チャレンジとコードを検証し、セッションを
 * 発行する。一度通ったコードは再利用できない。
 */
import { createRoute, RouteHandler } from "@hono/zod-openapi";
import { HTTPException } from "hono/http-exception";
import { beginChallengeUse, burnChallenge, verifyChallenge } from "../lib/loginChallenge";
import { enforceAccountRateLimit } from "../lib/rateLimit";
import { getUserById, readUserTotpSecret } from "../repositories/userRepository";
import { AuthSessionResponseSchema, LoginTotpRequestSchema } from "../schemas/auth";
import { consumeTotpCode } from "../services/auth/totpVerification";
import { issueSession } from "../services/auth/authSession";
import { requireDb } from "../lib/errors";

/** 同じユーザーへの TOTP 試行の上限。 */
const ACCOUNT_TOTP_LIMIT = 10;
const ACCOUNT_TOTP_WINDOW_MS = 5 * 60 * 1000;

export const authLoginTotpRoute = createRoute({
  method: "post",
  path: "/api/auth/login/totp",
  operationId: "authLoginTotp",
  tags: ["Auth"],
  summary: "TOTPコードで2要素ログインを完了",
  request: {
    body: { content: { "application/json": { schema: LoginTotpRequestSchema } }, required: true },
  },
  responses: {
    200: {
      content: { "application/json": { schema: AuthSessionResponseSchema } },
      description: "TOTP 検証が済み、セッションを発行した",
    },
  },
});

export const authLoginTotpHandler: RouteHandler<typeof authLoginTotpRoute> = async (c) => {
  const db = requireDb();
  const body = (await c.req.json().catch(() => null)) as {
    challenge?: unknown;
    code?: unknown;
  } | null;
  const challenge = typeof body?.challenge === "string" ? body.challenge : "";
  const code = typeof body?.code === "string" ? body.code : "";
  // チャレンジを取り直しながらの総当たりを止めるため、ユーザー単位でも数える
  const challengedUserId = verifyChallenge(challenge, "totp-login");
  if (challengedUserId !== undefined) {
    enforceAccountRateLimit(
      `login-totp-account:${challengedUserId}`,
      ACCOUNT_TOTP_LIMIT,
      ACCOUNT_TOTP_WINDOW_MS,
    );
  }
  // チャレンジは試行回数を数え（上限で失効）、成功時は消費して再利用を防ぐ
  const userId = beginChallengeUse(challenge, "totp-login");
  if (userId === undefined) {
    throw new HTTPException(401, {
      message: "チャレンジが無効か期限切れです。ログインし直してください",
    });
  }
  const user = await getUserById(db, userId);
  if (!user || !(await consumeTotpCode(db, user.id, readUserTotpSecret(user), code))) {
    throw new HTTPException(401, { message: "コードが違います" });
  }
  burnChallenge(challenge, "totp-login");
  const token = await issueSession(c, db, user.id);
  return c.json({
    user: { id: user.id, email: user.email, totp_enabled: user.totpEnabled },
    token,
  });
};
