/**
 * authListApiKeys.ts — 自分の API キー一覧（usecases）。
 * 平文キーは含まず、接頭辞と状態だけを返す。
 */
import { createRoute, RouteHandler, z } from "@hono/zod-openapi";
import { listApiKeyRows } from "../repositories/userRepository";
import { ApiKeyResponseSchema } from "../schemas/auth";
import { apiKeyToApi, requireApiKeyUser } from "../services/auth/authApiKeySupport";

export const authListApiKeysRoute = createRoute({
  method: "get",
  path: "/api/auth/api-keys",
  operationId: "authListApiKeys",
  tags: ["Auth"],
  summary: "APIキー一覧を取得",
  responses: {
    200: {
      content: { "application/json": { schema: z.array(ApiKeyResponseSchema) } },
      description: "自分のAPIキー一覧",
    },
  },
});

export const authListApiKeysHandler: RouteHandler<typeof authListApiKeysRoute> = async (c) => {
  const { db, userId } = requireApiKeyUser();
  const rows = await listApiKeyRows(db, userId);
  return c.json(rows.map(apiKeyToApi));
};
