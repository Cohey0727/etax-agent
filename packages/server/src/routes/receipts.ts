/**
 * receipts.ts — 領収書・証憑系ルートの登録（routes: 登録のみ）。
 */
import { OpenAPIHono } from "@hono/zod-openapi";
import { validationHook } from "../lib/validationHook";
import { analyzeReceiptHandler, analyzeReceiptRoute } from "../usecases/analyzeReceipt";
import { getReceiptContentHandler, getReceiptContentRoute } from "../usecases/getReceiptContent";
import { getReceiptHistoryHandler, getReceiptHistoryRoute } from "../usecases/getReceiptHistory";
import {
  linkReceiptHandler,
  linkReceiptRoute,
  linkReceiptValidationHook,
} from "../usecases/linkReceipt";
import { listReceiptsHandler, listReceiptsRoute } from "../usecases/listReceipts";
import {
  listTransactionReceiptsHandler,
  listTransactionReceiptsRoute,
} from "../usecases/listTransactionReceipts";
import { registerReceiptHandler, registerReceiptRoute } from "../usecases/registerReceipt";
import { unlinkReceiptHandler, unlinkReceiptRoute } from "../usecases/unlinkReceipt";

const app = new OpenAPIHono();
app.openapi(
  analyzeReceiptRoute,
  analyzeReceiptHandler,
  validationHook(() => "JSONボディが必要です"),
);
app.openapi(
  registerReceiptRoute,
  registerReceiptHandler,
  validationHook(() => "JSONボディが必要です"),
);
app.openapi(listReceiptsRoute, listReceiptsHandler);
app.openapi(getReceiptHistoryRoute, getReceiptHistoryHandler);
app.openapi(getReceiptContentRoute, getReceiptContentHandler);
app.openapi(linkReceiptRoute, linkReceiptHandler, linkReceiptValidationHook);
app.openapi(unlinkReceiptRoute, unlinkReceiptHandler);
app.openapi(listTransactionReceiptsRoute, listTransactionReceiptsHandler);

export default app;
