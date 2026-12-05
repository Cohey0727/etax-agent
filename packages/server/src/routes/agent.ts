/**
 * agent.ts — 対話エージェントルートの登録（routes: 登録のみ、ロジックは持たない）。
 */
import { OpenAPIHono } from "@hono/zod-openapi";
import { rateLimitMiddleware } from "../lib/rateLimit";
import {
  runAgentChatHandler,
  runAgentChatRoute,
  runAgentChatValidationHook,
} from "../usecases/runAgentChat";

/** 対話の IP 単位の集計期間と上限回数。 */
const AGENT_CHAT_WINDOW_MS = 60 * 1000;
const AGENT_CHAT_LIMIT = 30;

const app = new OpenAPIHono();
app.use(
  "/api/agent/chat",
  rateLimitMiddleware("agent-chat", AGENT_CHAT_LIMIT, AGENT_CHAT_WINDOW_MS),
);
app.openapi(runAgentChatRoute, runAgentChatHandler, runAgentChatValidationHook);

export default app;
