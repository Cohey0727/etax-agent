/**
 * authRevokeApiKey.ts — API キーの失効（usecases）。
 * 行は履歴として残し、失効時刻を打つ。失効は権限操作のため MCP
 * ツール化せず、この画面（人間の操作）だけが正規経路。
 */
import { createRoute, RouteHandler } from "@hono/zod-openapi";
import { HTTPException } from "hono/http-exception";
import { revokeApiKeyRow } from "../repositories/userRepository";
import { ApiKeyIdParamSchema, RevokeApiKeyResponseSchema } from "../schemas/auth";
import { requireApiKeyUser } from "../services/auth/authApiKeySupport";

export const authRevokeApiKeyRoute = createRoute({
  method: "delete",
  path: "/api/auth/api-keys/{id}",
  operationId: "authRevokeApiKey",
  tags: ["Auth"],
  summary: "APIキーを失効",
  request: { params: ApiKeyIdParamSchema },
  responses: {
    200: {
      content: { "application/json": { schema: RevokeApiKeyResponseSchema } },
      description: "APIキーを失効させた（行は履歴として残る）",
    },
  },
});

export const authRevokeApiKeyHandler: RouteHandler<typeof authRevokeApiKeyRoute> = async (c) => {
  const { db, userId } = requireApiKeyUser();
  const { id } = c.req.valid("param");
  const revoked = await revokeApiKeyRow(db, userId, id);
  if (!revoked) throw new HTTPException(404, { message: "APIキーが見つかりません" });
  return c.json({ revoked: true });
};
