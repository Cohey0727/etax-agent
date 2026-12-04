/**
 * settings.ts — 設定系ルートの登録（routes: 登録のみ）。
 */
import { OpenAPIHono } from "@hono/zod-openapi";
import { rateLimitMiddleware } from "../lib/rateLimit";
import { validationHook } from "../lib/validationHook";
import {
  getSystemOneSettingsHandler,
  getSystemOneSettingsRoute,
} from "../usecases/getSystemOneSettings";
import {
  getAgentConnectionSettingsHandler,
  getAgentConnectionSettingsRoute,
} from "../usecases/getAgentConnectionSettings";
import {
  updateAgentConnectionSettingsHandler,
  updateAgentConnectionSettingsRoute,
} from "../usecases/updateAgentConnectionSettings";
import {
  testSystemOneSettingsHandler,
  testSystemOneSettingsRoute,
} from "../usecases/testSystemOneSettings";
import {
  testAgentSettingsHandler,
  testAgentSettingsRoute,
} from "../usecases/testAgentSettings";
import {
  updateSystemOneSettingsHandler,
  updateSystemOneSettingsRoute,
} from "../usecases/updateSystemOneSettings";

const app = new OpenAPIHono();
app.use("/api/settings/agent/test", rateLimitMiddleware("agent-test", 10, 60 * 1000));
app.openapi(getSystemOneSettingsRoute, getSystemOneSettingsHandler);
app.openapi(
  updateSystemOneSettingsRoute,
  updateSystemOneSettingsHandler,
  validationHook(() => "JSONボディが必要です"),
);
app.openapi(
  testSystemOneSettingsRoute,
  testSystemOneSettingsHandler,
  validationHook(() => "JSONボディが必要です"),
);
app.openapi(
  testAgentSettingsRoute,
  testAgentSettingsHandler,
  validationHook(() => "JSONボディが必要です"),
);
app.openapi(getAgentConnectionSettingsRoute, getAgentConnectionSettingsHandler);
app.openapi(
  updateAgentConnectionSettingsRoute,
  updateAgentConnectionSettingsHandler,
  validationHook(() => "JSONボディが必要です"),
);

export default app;
