/**
 * authMagicLinkConsume.ts — ログインリンクの消費（usecases）。
 * 未登録のメールアドレスなら、パスワードなしのユーザーを作る
 * （パスワードレス登録）。TOTP 有効なユーザーは2段階目を必須にする。
 */
import { createRoute, RouteHandler } from "@hono/zod-openapi";
import { HTTPException } from "hono/http-exception";
import { issueChallenge } from "../lib/loginChallenge";
import {
  claimOrCreateUserByMailbox,
  consumeMagicLinkToken,
} from "../repositories/userRepository";
import {
  AuthSessionResponseSchema,
  MagicLinkConsumeRequestSchema,
  TotpChallengeResponseSchema,
} from "../schemas/auth";
import { issueInitialApiKey } from "../services/auth/initialApiKey";
import { issueSession } from "../services/auth/authSession";
import { requireDb } from "../lib/errors";

export const authMagicLinkConsumeRoute = createRoute({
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

export const authMagicLinkConsumeHandler: RouteHandler<typeof authMagicLinkConsumeRoute> = async (c) => {
  const db = requireDb();
  const body = (await c.req.json().catch(() => null)) as { token?: unknown } | null;
  const token = typeof body?.token === "string" ? body.token : "";
  const consumed = await db.transaction(async (tx) => {
    const email = token ? await consumeMagicLinkToken(tx, token) : undefined;
    return email ? claimOrCreateUserByMailbox(tx, email) : undefined;
  });
  if (!consumed) {
    throw new HTTPException(401, { message: "リンクが無効か期限切れです" });
  }
  const { user, isNewUser } = consumed;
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
