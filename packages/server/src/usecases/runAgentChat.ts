/**
 * runAgentChat.ts — 対話エージェントユースケース（要 AGENT_API_KEY）。
 *
 * 処理の本体は services/agent/executeAgentChat（MCP の run_agent_chat ツールと
 * 共用）。本体の失敗（AgentChatError）は app.onError が HTTP ステータスへ変換する。
 */
import { createRoute, RouteHandler } from "@hono/zod-openapi";
import { bodyValidationHook } from "../lib/validationHook";
import { AgentChatRequestSchema, AgentChatResponseSchema } from "../schemas/agentChat";
import { ErrorSchema } from "../schemas/common";
import { executeAgentChat } from "../services/agent/executeAgentChat";

export const runAgentChatRoute = createRoute({
  method: "post",
  path: "/api/agent/chat",
  operationId: "runAgentChat",
  tags: ["Agent"],
  summary: "対話エージェント（要 AGENT_API_KEY）",
  request: {
    body: { content: { "application/json": { schema: AgentChatRequestSchema } }, required: true },
  },
  responses: {
    200: {
      content: { "application/json": { schema: AgentChatResponseSchema } },
      description: "エージェント応答",
    },
    400: {
      content: { "application/json": { schema: ErrorSchema } },
      description: "messages 配列が不足・添付ファイルが不正",
    },
    500: {
      content: { "application/json": { schema: ErrorSchema } },
      description: "設定不備または内部エラー",
    },
    502: {
      content: { "application/json": { schema: ErrorSchema } },
      description: "LLM 呼び出し失敗",
    },
    503: {
      content: { "application/json": { schema: ErrorSchema } },
      description: "AGENT_API_KEY 未設定",
    },
  },
});

/** ボディの項目が不正なときの文言。 */
export const runAgentChatValidationHook = bodyValidationHook("messages 配列が必要です");

export const runAgentChatHandler: RouteHandler<typeof runAgentChatRoute> = async (c) => {
  return c.json(await executeAgentChat(c.req.valid("json"), c.req.raw.signal), 200);
};
