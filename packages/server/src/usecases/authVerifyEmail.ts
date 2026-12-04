/**
 * authVerifyEmail.ts — 登録時のメールアドレス確認（usecases）。
 * 確認メールのリンク（?verify=<token>）を画面が消費しに来る。トークンは
 * 24時間有効・1回限り。確認できたら確認済みに更新してセッションを発行する
 * （TOTP 有効な既存ユーザーが再確認する場合はチャレンジを返す）。
 */
import { createRoute, RouteHandler } from "@hono/zod-openapi";
import { HTTPException } from "hono/http-exception";
import { issueChallenge } from "../lib/loginChallenge";
import {
  consumeEmailVerificationToken,
  getUserById,
  markEmailVerified,
} from "../repositories/userRepository";
import {
  AuthSessionResponseSchema,
  TotpChallengeResponseSchema,
  VerifyEmailRequestSchema,
} from "../schemas/auth";
import { issueInitialApiKey } from "../services/auth/initialApiKey";
import { issueSession, requireAuthDb } from "./authSession";

export const verifyEmailRoute = createRoute({
  method: "post",
  path: "/api/auth/verify-email",
  operationId: "authVerifyEmail",
  tags: ["Auth"],
  summary: "確認トークンでメールアドレスを認証",
  request: {
    body: { content: { "application/json": { schema: VerifyEmailRequestSchema } }, required: true },
  },
  responses: {
    200: {
      content: {
        "application/json": {
          schema: AuthSessionResponseSchema.or(TotpChallengeResponseSchema),
        },
      },
      description: "メール確認が完了し、セッションを発行した",
    },
  },
});

export const verifyEmailHandler: RouteHandler<typeof verifyEmailRoute> = async (c) => {
  const db = requireAuthDb();
  const body = (await c.req.json().catch(() => null)) as { token?: unknown } | null;
  const token = typeof body?.token === "string" ? body.token : "";
  const user = await db.transaction(async (tx) => {
    const userId = token ? await consumeEmailVerificationToken(tx, token) : undefined;
    if (userId === undefined) return undefined;
    const found = await getUserById(tx, userId);
    if (!found) return undefined;
    await markEmailVerified(tx, found.id);
    return found;
  });
  if (!user) {
    throw new HTTPException(401, { message: "確認リンクが無効か期限切れです" });
  }
  if (user.totpEnabled) {
    return c.json({
      totp_required: true as const,
      challenge: issueChallenge(user.id, "totp-login"),
    });
  }
  const sessionToken = await issueSession(c, db, user.id);
  // メール確認の完了が SaaS 運用でのサインアップ完了点。初回 API キーを
  // 発行し、この応答に平文を載せる（提示済みなら発行しない）。
  const initial = await issueInitialApiKey(db, user.id);
  return c.json({
    user: { id: user.id, email: user.email, totp_enabled: user.totpEnabled },
    token: sessionToken,
    ...(initial ? { initial_api_key: initial.key } : {}),
  });
};
