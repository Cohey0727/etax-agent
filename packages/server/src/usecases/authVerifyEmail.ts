/**
 * authVerifyEmail.ts — 登録時とアカウント連携時のメールアドレス確認（usecases）。
 * 確認メールのリンク（?verify=<token>）を画面が消費しに来る。トークンは
 * 24時間有効・1回限り。確認できたら確認済みに更新してセッションを発行する
 * （TOTP 有効な既存ユーザーが再確認する場合はチャレンジを返す）。
 * アカウント連携の保留がある場合は、この確認をもって連携を確定する。
 */
import { createRoute, RouteHandler } from "@hono/zod-openapi";
import { HTTPException } from "hono/http-exception";
import { issueChallenge } from "../lib/loginChallenge";
import {
  applyUserPendingLink,
  clearUserPendingLink,
  consumeEmailVerificationToken,
  getUserByEmail,
  getUserById,
  markEmailVerified,
} from "../repositories/userRepository";
import {
  AuthSessionResponseSchema,
  TotpChallengeResponseSchema,
  VerifyEmailRequestSchema,
} from "../schemas/auth";
import { issueInitialApiKey } from "../services/auth/initialApiKey";
import { issueSession } from "../services/auth/authSession";
import { requireDb } from "../lib/errors";

export const authVerifyEmailRoute = createRoute({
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

export const authVerifyEmailHandler: RouteHandler<typeof authVerifyEmailRoute> = async (c) => {
  const db = requireDb();
  const body = (await c.req.json().catch(() => null)) as { token?: unknown } | null;
  const token = typeof body?.token === "string" ? body.token : "";
  const result = await db.transaction(async (tx) => {
    const userId = token ? await consumeEmailVerificationToken(tx, token) : undefined;
    if (userId === undefined) return undefined;
    const found = await getUserById(tx, userId);
    if (!found) return undefined;
    await markEmailVerified(tx, found.id);
    if (!found.pendingEmail) return { user: found, linkConflict: false };
    // アカウント連携の確認: 保留中のメールアドレスを本人のものとして確定する。
    // 確認待ちの間に同じメールアドレスが登録済みになっていたら連携は取り消す。
    const conflict = await getUserByEmail(tx, found.pendingEmail);
    if (conflict && conflict.id !== found.id) {
      await clearUserPendingLink(tx, found.id);
      return { user: found, linkConflict: true };
    }
    const linked = await applyUserPendingLink(tx, found.id);
    return { user: linked ?? found, linkConflict: false };
  });
  if (!result) {
    throw new HTTPException(401, { message: "確認リンクが無効か期限切れです" });
  }
  if (result.linkConflict) {
    throw new HTTPException(409, { message: "このメールアドレスは登録済みです" });
  }
  const user = result.user;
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
    user: {
      id: user.id,
      email: user.email,
      totp_enabled: user.totpEnabled,
      anonymous: user.isAnonymous,
    },
    token: sessionToken,
    ...(initial ? { initial_api_key: initial.key } : {}),
  });
};
