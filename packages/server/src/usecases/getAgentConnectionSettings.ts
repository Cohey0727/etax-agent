/**
 * getAgentConnectionSettings.ts — AI接続設定（トークン持ち込み / BYOK）の
 * 取得ユースケース。APIキーの実値は返さず、設定済みかどうかだけを返す。
 */
import { createRoute, RouteHandler } from "@hono/zod-openapi";
import { HTTPException } from "hono/http-exception";
import { loadAgentConfig } from "../lib/config";
import { getDb } from "../lib/db";
import { readStoredAgentSettings } from "../repositories/agentSettingsRepository";
import { AgentConnectionSettingsResponseSchema } from "../schemas/agentSettings";
import { ErrorSchema } from "../schemas/common";
import { toAgentConnectionSettingsResponse } from "../services/agent/agentConnectionSettingsView";

export const getAgentConnectionSettingsRoute = createRoute({
  method: "get",
  path: "/api/settings/agent-connection",
  operationId: "getAgentConnectionSettings",
  tags: ["Settings"],
  summary: "AI接続設定（自分のAPIキー）の取得",
  responses: {
    200: {
      content: { "application/json": { schema: AgentConnectionSettingsResponseSchema } },
      description: "保存済みの接続設定（APIキーは有無のみ）",
    },
    503: {
      content: { "application/json": { schema: ErrorSchema } },
      description: "データベース未設定",
    },
  },
});

export const getAgentConnectionSettingsHandler: RouteHandler<
  typeof getAgentConnectionSettingsRoute
> = async (c) => {
  const db = getDb();
  if (!db) throw new HTTPException(503, { message: "データベースが設定されていません" });
  const stored = await readStoredAgentSettings(db);
  return c.json(toAgentConnectionSettingsResponse(stored, loadAgentConfig()), 200);
};
