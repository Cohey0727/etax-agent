/**
 * authAnonymous.ts — 匿名利用の開始ユースケース（usecases）。
 *
 * 登録なしで使い始められる無料利用。匿名ユーザーを1つ作ってセッションを
 * 発行する（データはそのユーザーに紐付けて保持され、ブラウザのセッション
 * Cookie / トークンで再訪時も同じデータが見える）。
 * 匿名ユーザーの制約（画像アップロード不可・AIチャット不可・e-Tax連携
 * 不可）は lib/accessProfile の capabilities で各 API がゲートする。
 * MCP は利用可能（セッションで API キーを発行できる）。
 */
import { createRoute, RouteHandler } from "@hono/zod-openapi";
import { createAnonymousUser } from "../repositories/userRepository";
import { AuthSessionResponseSchema } from "../schemas/auth";
import { issueSession, requireAuthDb } from "./authSession";

export const anonymousStartRoute = createRoute({
  method: "post",
  path: "/api/auth/anonymous",
  responses: {
    200: {
      content: { "application/json": { schema: AuthSessionResponseSchema } },
      description: "匿名ユーザーを作成してセッションを発行した",
    },
  },
});

export const anonymousStartHandler: RouteHandler<typeof anonymousStartRoute> = async (c) => {
  const db = requireAuthDb();
  const user = await createAnonymousUser(db);
  const token = await issueSession(c, db, user.id);
  return c.json({
    user: {
      id: user.id,
      email: user.email,
      totp_enabled: false,
      anonymous: true,
      capabilities: { image_upload: false, agent_chat: false, etax_linkage: false },
    },
    token,
  });
};
