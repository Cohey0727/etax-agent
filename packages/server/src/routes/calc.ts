/**
 * calc.ts — 計算系ルートの登録（routes: 登録のみ、ロジックは持たない）。
 */
import { OpenAPIHono } from "@hono/zod-openapi";
import {
  defaultValidationHook,
  taxYearValidationMessage,
  validationHook,
} from "../lib/validationHook";
import { calculateAggregateHandler, calculateAggregateRoute } from "../usecases/calculateAggregate";
import {
  calculateTrialBalanceHandler,
  calculateTrialBalanceRoute,
  calculateTrialBalanceValidationMessage,
} from "../usecases/calculateTrialBalance";
import {
  calculateAmendmentHandler,
  calculateAmendmentRoute,
  calculateAmendmentValidationMessage,
} from "../usecases/calculateAmendment";
import {
  calculateConsumptionHandler,
  calculateConsumptionRoute,
} from "../usecases/calculateConsumption";
import { calculateIncomeTaxHandler, calculateIncomeTaxRoute } from "../usecases/calculateIncomeTax";
import {
  calculateFurusatoLimitHandler,
  calculateFurusatoLimitRoute,
} from "../usecases/calculateFurusatoLimit";

const app = new OpenAPIHono();
app.openapi(calculateAggregateRoute, calculateAggregateHandler, defaultValidationHook);
app.openapi(
  calculateTrialBalanceRoute,
  calculateTrialBalanceHandler,
  validationHook(calculateTrialBalanceValidationMessage),
);
app.openapi(calculateConsumptionRoute, calculateConsumptionHandler, defaultValidationHook);
app.openapi(
  calculateAmendmentRoute,
  calculateAmendmentHandler,
  validationHook(calculateAmendmentValidationMessage),
);
app.openapi(
  calculateIncomeTaxRoute,
  calculateIncomeTaxHandler,
  validationHook(taxYearValidationMessage),
);
app.openapi(
  calculateFurusatoLimitRoute,
  calculateFurusatoLimitHandler,
  validationHook(taxYearValidationMessage),
);

export default app;
