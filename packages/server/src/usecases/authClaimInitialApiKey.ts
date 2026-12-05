/**
 * authClaimInitialApiKey.ts — 初回 API キーの提示（usecases）。
 * OAuth の戻りなど、サインアップ応答に平文を載せられなかった経路の
 * 受け口。発行は権限昇格にあたるため、他のキー操作と同じくセッション
 * 専用（API キー認証ではミドルウェアが 403 にする）で、MCP ツール化
 * もしない。
 */
import { createRoute, RouteHandler } from "@hono/zod-openapi";
import { ClaimInitialApiKeyResponseSchema } from "../schemas/auth";
import { claimInitialApiKey } from "../services/auth/initialApiKey";
import { apiKeyToApi, requireApiKeyUser } from "../services/auth/authApiKeySupport";

export const authClaimInitialApiKeyRoute = createRoute({
  method: "post",
  path: "/api/auth/api-keys/initial",
  operationId: "authClaimInitialApiKey",
  tags: ["Auth"],
  summary: "初回APIキーを取得",
  responses: {
    200: {
      content: { "application/json": { schema: ClaimInitialApiKeyResponseSchema } },
      description:
        "初回 API キーを提示した（提示できる場合だけ平文つきで返る。提示済み・有効なキー保有済みは api_key が null）",
    },
  },
});

export const authClaimInitialApiKeyHandler: RouteHandler<typeof authClaimInitialApiKeyRoute> = async (
  c,
) => {
  const { db, userId } = requireApiKeyUser();
  const issued = await claimInitialApiKey(db, userId);
  return c.json({ api_key: issued ? { ...apiKeyToApi(issued.row), key: issued.key } : null });
};
