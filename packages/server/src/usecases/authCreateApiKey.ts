/**
 * authCreateApiKey.ts — API キーの発行（usecases）。
 * 平文キーは発行時のレスポンスでだけ返す（DB にはハッシュのみ）。
 * 発行は権限昇格にあたるため MCP ツール化せず、この画面（人間の操作）
 * だけが正規経路。
 */
import { createRoute, RouteHandler } from "@hono/zod-openapi";
import { HTTPException } from "hono/http-exception";
import { createApiKey } from "../repositories/userRepository";
import { ApiKeyResponseSchema, CreateApiKeyRequestSchema } from "../schemas/auth";
import { apiKeyToApi, requireApiKeyUser } from "../services/auth/authApiKeySupport";

/** 有効期限の入力を検証する。null・未指定は無期限（null を返す）。過去・解釈不能は 400。 */
function parseExpiresAt(input: string | null | undefined): Date | null {
  if (input === null || input === undefined) return null;
  const date = new Date(input);
  if (Number.isNaN(date.getTime())) {
    throw new HTTPException(400, { message: "有効期限の形式が不正です" });
  }
  if (date.getTime() <= Date.now()) {
    throw new HTTPException(400, { message: "有効期限には未来の日時を指定してください" });
  }
  return date;
}

export const authCreateApiKeyRoute = createRoute({
  method: "post",
  path: "/api/auth/api-keys",
  operationId: "authCreateApiKey",
  tags: ["Auth"],
  summary: "APIキーを発行",
  request: {
    body: {
      content: { "application/json": { schema: CreateApiKeyRequestSchema } },
      required: true,
    },
  },
  responses: {
    200: {
      content: { "application/json": { schema: ApiKeyResponseSchema } },
      description: "APIキーを発行した（平文キーはこの応答でのみ返す）",
    },
  },
});

export const authCreateApiKeyHandler: RouteHandler<typeof authCreateApiKeyRoute> = async (c) => {
  const { db, userId } = requireApiKeyUser();
  const body = c.req.valid("json");
  const expiresAt = parseExpiresAt(body.expires_at);
  const { row, key } = await createApiKey(db, userId, body.name, expiresAt, body.scope);
  return c.json({ ...apiKeyToApi(row), key });
};
