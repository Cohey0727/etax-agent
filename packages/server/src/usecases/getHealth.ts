/**
 * getHealth.ts — 疎通確認ユースケース（usecases）。
 */
import { createRoute, RouteHandler } from "@hono/zod-openapi";
import { loadAgentConfig, loadStorageConfig } from "../lib/config";
import { areTablesReady, isDatabaseConfigured, pingDb } from "../lib/db";
import { HealthResponse, HealthResponseSchema } from "../schemas/health";

export const getHealthRoute = createRoute({
  method: "get",
  path: "/api/health",
  operationId: "getHealth",
  tags: ["Health"],
  summary: "疎通確認（DB疎通・初期化状態・LLM/ストレージの設定有無を返す）",
  responses: {
    200: {
      content: { "application/json": { schema: HealthResponseSchema } },
      description: "サーバー状態（正常）",
    },
    503: {
      content: { "application/json": { schema: HealthResponseSchema } },
      description: "DB 接続不可",
    },
  },
});

export const getHealthHandler: RouteHandler<typeof getHealthRoute> = async (c) => {
  let agentConfigured = false;
  let agentSchema: string | null;
  try {
    const cfg = loadAgentConfig();
    agentConfigured = Boolean(cfg.apiKey);
    agentSchema = cfg.schema;
  } catch {
    agentSchema = null;
  }
  const dbConfigured = isDatabaseConfigured();
  const dbReachable = dbConfigured ? await pingDb() : true;
  const dbReady = !dbConfigured || (dbReachable && areTablesReady());
  const ok = !dbConfigured || dbReachable;
  const response: HealthResponse = {
    ok,
    service: "etax-agent",
    dbConfigured,
    dbReady,
    agentConfigured,
    agentSchema,
    storageConfigured: loadStorageConfig().configured,
  };
  return c.json(response, ok ? 200 : 503);
};
