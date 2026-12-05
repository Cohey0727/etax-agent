/**
 * updateAgentConnectionSettings.ts — AI接続設定（トークン持ち込み / BYOK）の
 * 保存ユースケース。保存した値はその場で有効になり、以降の AI チャットと
 * 領収書解析に使われる。APIキーは保存時暗号化される。
 * キーは「新しい値が来たら差し替え、来なければ維持、clearApiKey で削除」。
 * カスタムの接続先は保存前に SSRF 検証を通す。
 */
import { createRoute, RouteHandler } from "@hono/zod-openapi";
import { HTTPException } from "hono/http-exception";
import { loadAgentConfig } from "../lib/config";
import { getDb } from "../lib/db";
import { assertSafeUserBaseUrl, UnsafeUrlError } from "../lib/ssrfGuard";
import { saveAgentSettings } from "../repositories/agentSettingsRepository";
import {
  AgentConnectionSettingsResponseSchema,
  UpdateAgentConnectionSettingsRequestSchema,
} from "../schemas/agentSettings";
import { ErrorSchema } from "../schemas/common";
import { toAgentConnectionSettingsResponse } from "../services/agent/agentConnectionSettingsView";

export const updateAgentConnectionSettingsRoute = createRoute({
  method: "put",
  path: "/api/settings/agent-connection",
  operationId: "updateAgentConnectionSettings",
  tags: ["Settings"],
  summary: "AI接続設定（自分のAPIキー）の保存",
  request: {
    body: {
      required: true,
      content: { "application/json": { schema: UpdateAgentConnectionSettingsRequestSchema } },
    },
  },
  responses: {
    200: {
      content: { "application/json": { schema: AgentConnectionSettingsResponseSchema } },
      description: "保存後の接続設定",
    },
    400: {
      content: { "application/json": { schema: ErrorSchema } },
      description: "JSONボディが不正・接続先が許可されていない",
    },
    503: {
      content: { "application/json": { schema: ErrorSchema } },
      description: "データベース未設定",
    },
  },
});

export const updateAgentConnectionSettingsHandler: RouteHandler<
  typeof updateAgentConnectionSettingsRoute
> = async (c) => {
  const db = getDb();
  if (!db) throw new HTTPException(503, { message: "データベースが設定されていません" });
  const body = c.req.valid("json");
  if (body.baseUrl.trim()) {
    try {
      await assertSafeUserBaseUrl(body.baseUrl.trim());
    } catch (e) {
      if (e instanceof UnsafeUrlError) throw new HTTPException(400, { message: e.message });
      throw e;
    }
  }
  const saved = await saveAgentSettings(db, {
    baseUrl: body.baseUrl,
    model: body.model,
    apiKey: body.apiKey,
    clearApiKey: body.clearApiKey,
  });
  return c.json(toAgentConnectionSettingsResponse(saved, loadAgentConfig()), 200);
};
