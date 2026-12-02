/**
 * authRevokeApiKey.ts — API キーの失効（usecases）。
 * 行は履歴として残し、失効時刻を打つ。失効は権限操作のため MCP
 * ツール化せず、この画面（人間の操作）だけが正規経路。
 */
import { createRoute, RouteHandler, z } from "@hono/zod-openapi";
import { HTTPException } from "hono/http-exception";
import { revokeApiKeyRow } from "../repositories/userRepository";
import { requireApiKeyUser } from "./authApiKeySupport";

export const revokeApiKeyRoute = createRoute({
  method: "delete",
  path: "/api/auth/api-keys/{id}",
  operationId: "authRevokeApiKey",
  request: { params: z.object({ id: z.string() }) },
  responses: {
    200: {
      content: { "application/json": { schema: z.object({ revoked: z.boolean() }) } },
      description: "APIキーを失効させた（行は履歴として残る）",
    },
  },
});

export const revokeApiKeyHandler: RouteHandler<typeof revokeApiKeyRoute> = async (c) => {
  const { db, userId } = requireApiKeyUser();
  const id = Number(c.req.param("id"));
  if (!Number.isInteger(id)) throw new HTTPException(400, { message: "id が不正です" });
  const revoked = await revokeApiKeyRow(db, userId, id);
  if (!revoked) throw new HTTPException(404, { message: "APIキーが見つかりません" });
  return c.json({ revoked: true });
};
