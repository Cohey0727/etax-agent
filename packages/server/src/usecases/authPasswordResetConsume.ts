/**
 * authPasswordResetConsume.ts — パスワード再設定リンクの消費（usecases）。
 * トークンを検証（期限・未使用）してパスワードを新しい値に更新し、
 * トークンを無効化する。セッションは発行しない（画面はログインへ戻す）。
 */
import { createRoute, RouteHandler } from "@hono/zod-openapi";
import { HTTPException } from "hono/http-exception";
import { consumePasswordResetToken, setUserPassword } from "../repositories/userRepository";
import { EmptyObjectResponseSchema, PasswordResetConsumeRequestSchema } from "../schemas/auth";
import { requireDb } from "../lib/errors";

export const authPasswordResetConsumeRoute = createRoute({
  method: "post",
  path: "/api/auth/password-reset/consume",
  operationId: "authPasswordResetConsume",
  tags: ["Auth"],
  summary: "パスワード再設定リンクを消費して新しいパスワードを設定",
  request: {
    body: {
      content: { "application/json": { schema: PasswordResetConsumeRequestSchema } },
      required: true,
    },
  },
  responses: {
    200: {
      content: { "application/json": { schema: EmptyObjectResponseSchema } },
      description: "パスワードを再設定した",
    },
  },
});

export const authPasswordResetConsumeHandler: RouteHandler<
  typeof authPasswordResetConsumeRoute
> = async (c) => {
  const db = requireDb();
  const { token, password } = c.req.valid("json");
  const userId = await db.transaction(async (tx) => {
    const consumedUserId = token ? await consumePasswordResetToken(tx, token) : undefined;
    if (consumedUserId === undefined) return undefined;
    await setUserPassword(tx, consumedUserId, password);
    return consumedUserId;
  });
  if (userId === undefined) {
    throw new HTTPException(401, { message: "リンクが無効か期限切れです" });
  }
  return c.json({});
};
