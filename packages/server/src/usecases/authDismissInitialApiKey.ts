/**
 * authDismissInitialApiKey.ts — 初回 API キーの提示終了（usecases）。
 * セットアップ画面を閉じた時点で呼ばれ、提示済みを記録して平文の保持を
 * 消す。開いただけでは記録しないための対の受け口。キー操作と同じく
 * セッション専用（API キー認証ではミドルウェアが 403 にする）で、
 * MCP ツール化もしない。
 */
import { createRoute, RouteHandler } from "@hono/zod-openapi";
import { DismissInitialApiKeyResponseSchema } from "../schemas/auth";
import { dismissInitialApiKey } from "../services/auth/initialApiKey";
import { requireApiKeyUser } from "../services/auth/authApiKeySupport";

export const authDismissInitialApiKeyRoute = createRoute({
  method: "post",
  path: "/api/auth/api-keys/initial/dismiss",
  operationId: "authDismissInitialApiKey",
  tags: ["Auth"],
  summary: "初回APIキーの提示完了を記録",
  responses: {
    200: {
      content: { "application/json": { schema: DismissInitialApiKeyResponseSchema } },
      description: "初回 API キーの提示を終えた（提示済みを記録し、平文の保持を消した）",
    },
  },
});

export const authDismissInitialApiKeyHandler: RouteHandler<
  typeof authDismissInitialApiKeyRoute
> = async (c) => {
  const { db, userId } = requireApiKeyUser();
  await dismissInitialApiKey(db, userId);
  return c.json({ dismissed: true });
};
