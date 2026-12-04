/**
 * agent.ts — 対話エージェントルートの登録（routes: 登録のみ、ロジックは持たない）。
 */
import { OpenAPIHono } from "@hono/zod-openapi";
import { rateLimitMiddleware } from "../lib/rateLimit";
import { runAgentChatHandler, runAgentChatRoute } from "../usecases/runAgentChat";

const app = new OpenAPIHono();
app.use("/api/agent/chat", rateLimitMiddleware("agent-chat", 30, 60 * 1000));
app.openapi(runAgentChatRoute, runAgentChatHandler);

export default app;
