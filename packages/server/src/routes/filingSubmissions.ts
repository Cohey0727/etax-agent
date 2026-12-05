/**
 * filingSubmissions.ts — 提出の記録ルートの登録（routes: 登録のみ、
 * ロジックは持たない）。
 */
import { OpenAPIHono } from "@hono/zod-openapi";
import {
  attachFilingReceiptHandler,
  attachFilingReceiptRoute,
  attachFilingReceiptValidationHook,
} from "../usecases/attachFilingReceipt";
import {
  deleteFilingSubmissionHandler,
  deleteFilingSubmissionRoute,
} from "../usecases/deleteFilingSubmission";
import {
  getFilingReceiptContentHandler,
  getFilingReceiptContentRoute,
} from "../usecases/getFilingReceiptContent";
import {
  getFilingSubmissionHistoryHandler,
  getFilingSubmissionHistoryRoute,
} from "../usecases/getFilingSubmissionHistory";
import {
  getFilingSubmissionsHandler,
  getFilingSubmissionsRoute,
} from "../usecases/getFilingSubmissions";
import {
  saveFilingSubmissionHandler,
  saveFilingSubmissionRoute,
  saveFilingSubmissionValidationHook,
} from "../usecases/saveFilingSubmission";

const app = new OpenAPIHono();
app.openapi(getFilingSubmissionsRoute, getFilingSubmissionsHandler);
app.openapi(getFilingSubmissionHistoryRoute, getFilingSubmissionHistoryHandler);
app.openapi(
  saveFilingSubmissionRoute,
  saveFilingSubmissionHandler,
  saveFilingSubmissionValidationHook,
);
app.openapi(deleteFilingSubmissionRoute, deleteFilingSubmissionHandler);
app.openapi(
  attachFilingReceiptRoute,
  attachFilingReceiptHandler,
  attachFilingReceiptValidationHook,
);
app.openapi(getFilingReceiptContentRoute, getFilingReceiptContentHandler);

export default app;
