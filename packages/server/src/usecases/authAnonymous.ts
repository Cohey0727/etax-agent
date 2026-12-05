/**
 * authAnonymous.ts — 匿名利用の開始ユースケース（usecases）。
 *
 * 登録なしで使い始められる無料利用。匿名ユーザーを1つ作ってセッションを
 * 発行する（データはそのユーザーに紐付けて保持され、ブラウザのセッション
 * Cookie / トークンで再訪時も同じデータが見える）。
 * 匿名ユーザーの制約（AI 機能＝AIチャット・画像の自動判定が不可）は
 * lib/accessProfile の capabilities で各 API がゲートする。画像アップ
 * ロードと MCP は利用可能（セッションで API キーを発行できる）。
 */
import { createRoute, RouteHandler } from "@hono/zod-openapi";
import { createAnonymousUser } from "../repositories/userRepository";
import { AuthSessionResponseSchema } from "../schemas/auth";
import { issueInitialApiKey } from "../services/auth/initialApiKey";
import { issueSession } from "../services/auth/authSession";
import { requireDb } from "../lib/errors";

export const authAnonymousRoute = createRoute({
  method: "post",
  path: "/api/auth/anonymous",
  operationId: "authAnonymous",
  tags: ["Auth"],
  summary: "匿名利用セッションを開始",
  responses: {
    200: {
      content: { "application/json": { schema: AuthSessionResponseSchema } },
      description: "匿名ユーザーを作成してセッションを発行した",
    },
  },
});

export const authAnonymousHandler: RouteHandler<typeof authAnonymousRoute> = async (c) => {
  const db = requireDb();
  const user = await createAnonymousUser(db);
  const token = await issueSession(c, db, user.id);
  // 匿名利用の開始もサインアップにあたるため、初回 API キーを発行し、
  // この応答でだけ平文を返す（匿名でも MCP は利用できる）。
  const initial = await issueInitialApiKey(db, user.id);
  return c.json({
    user: {
      id: user.id,
      email: user.email,
      totp_enabled: false,
      anonymous: true,
      capabilities: {
        image_upload: true,
        agent_chat: false,
        csv_auto_mapping: false,
        image_auto_analysis: false,
      },
    },
    token,
    ...(initial ? { initial_api_key: initial.key } : {}),
  });
};
