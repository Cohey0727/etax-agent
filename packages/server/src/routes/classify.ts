/**
 * classify.ts — 科目判定系ルートの登録（routes: 登録のみ）。
 */
import { OpenAPIHono } from "@hono/zod-openapi";
import { defaultValidationHook, validationHook } from "../lib/validationHook";
import { classifyAccountHandler, classifyAccountRoute } from "../usecases/classifyAccount";
import {
  classifyAccountsBatchHandler,
  classifyAccountsBatchRoute,
} from "../usecases/classifyAccountsBatch";
import {
  recordClassificationFeedbackHandler,
  recordClassificationFeedbackRoute,
} from "../usecases/recordClassificationFeedback";
import { getJevPromptHandler, getJevPromptRoute } from "../usecases/getJevPrompt";
import { getRegexRulesHandler, getRegexRulesRoute } from "../usecases/getRegexRules";
import { updateJevPromptHandler, updateJevPromptRoute } from "../usecases/updateJevPrompt";
import { updateRegexRulesHandler, updateRegexRulesRoute } from "../usecases/updateRegexRules";

const app = new OpenAPIHono();
app.openapi(classifyAccountRoute, classifyAccountHandler, defaultValidationHook);
app.openapi(
  classifyAccountsBatchRoute,
  classifyAccountsBatchHandler,
  validationHook((issuePaths) =>
    issuePaths.some((path) => path === "items")
      ? "items は200件以内で指定してください"
      : "JSONボディが必要です",
  ),
);
app.openapi(
  recordClassificationFeedbackRoute,
  recordClassificationFeedbackHandler,
  defaultValidationHook,
);
app.openapi(getRegexRulesRoute, getRegexRulesHandler);
app.openapi(
  updateRegexRulesRoute,
  updateRegexRulesHandler,
  validationHook((issuePaths) =>
    issuePaths.some((path) => path === "rules")
      ? "rules は500件以内で指定してください"
      : "JSONボディが必要です",
  ),
);
app.openapi(getJevPromptRoute, getJevPromptHandler);
app.openapi(
  updateJevPromptRoute,
  updateJevPromptHandler,
  validationHook((issuePaths) =>
    issuePaths.some((path) => path === "prompt")
      ? "prompt は8000文字以内で指定してください"
      : "JSONボディが必要です",
  ),
);

export default app;
