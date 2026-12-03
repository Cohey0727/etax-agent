/**
 * authMagicLinkConsume.ts — ログインリンクの消費（usecases）。
 * 未登録のメールアドレスなら、パスワードなしのユーザーを作る
 * （パスワードレス登録）。TOTP 有効なユーザーは2段階目を必須にする。
 */
import { createRoute, RouteHandler } from "@hono/zod-openapi";
import { HTTPException } from "hono/http-exception";
import { issueChallenge } from "../lib/loginChallenge";
import {
  clearUserPassword,
  consumeMagicLinkToken,
  createPasswordlessUser,
  getUserByEmail,
  markEmailVerified,
} from "../repositories/userRepository";
import {
  AuthSessionResponseSchema,
  MagicLinkConsumeRequestSchema,
  TotpChallengeResponseSchema,
} from "../schemas/auth";
import { issueInitialApiKey } from "../services/auth/initialApiKey";
import { issueSession, requireAuthDb } from "./authSession";

export const magicLinkConsumeRoute = createRoute({
  method: "post",
  path: "/api/auth/magic-link/consume",
  operationId: "authMagicLinkConsume",
  tags: ["Auth"],
  summary: "ログインリンクを消費してログイン",
  request: {
    body: {
      content: { "application/json": { schema: MagicLinkConsumeRequestSchema } },
      required: true,
    },
  },
  responses: {
    200: {
      content: {
        "application/json": {
          schema: AuthSessionResponseSchema.or(TotpChallengeResponseSchema),
        },
      },
      description: "リンクを消費した（TOTP 有効時はチャレンジを返す）",
    },
  },
});

export const magicLinkConsumeHandler: RouteHandler<typeof magicLinkConsumeRoute> = async (c) => {
  const db = requireAuthDb();
  const body = (await c.req.json().catch(() => null)) as { token?: unknown } | null;
  const token = typeof body?.token === "string" ? body.token : "";
  const email = token ? await consumeMagicLinkToken(db, token) : undefined;
  if (!email) {
    throw new HTTPException(401, { message: "リンクが無効か期限切れです" });
  }
  const existing = await getUserByEmail(db, email);
  if (existing && !existing.emailVerified && existing.passwordHash) {
    // リンクを開けた = メールボックス所有者。未確認のパスワード登録が
    // 先行していた場合は資格情報を引き継がない（OAuth 統合と同じ扱い）。
    await clearUserPassword(db, existing.id);
    await markEmailVerified(db, existing.id);
    existing.passwordHash = "";
    existing.emailVerified = true;
  }
  const isNewUser = !existing;
  const user = existing ?? (await createPasswordlessUser(db, email));
  // TOTP 有効なユーザーはパスワード経路と同じく2段階目を必須にする
  // （マジックリンクだけで 2FA を迂回させない）。
  if (user.totpEnabled) {
    return c.json({
      totp_required: true as const,
      challenge: issueChallenge(user.id, "totp-login"),
    });
  }
  const sessionToken = await issueSession(c, db, user.id);
  // 未登録メールでの消費はパスワードレス登録（サインアップ完了）にあたるため、
  // 新規ユーザーのときだけ初回 API キーを発行し、この応答でだけ平文を返す。
  const initial = isNewUser ? await issueInitialApiKey(db, user.id) : null;
  return c.json({
    user: { id: user.id, email: user.email, totp_enabled: user.totpEnabled },
    token: sessionToken,
    ...(initial ? { initial_api_key: initial.key } : {}),
  });
};
