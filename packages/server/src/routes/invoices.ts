/**
 * invoices.ts — 請求書ルートの登録（routes: 登録のみ、ロジックは持たない）。
 */
import { OpenAPIHono } from "@hono/zod-openapi";
import {
  createInvoiceHandler,
  createInvoiceRoute,
  createInvoiceValidationHook,
} from "../usecases/createInvoice";
import {
  createInvoiceCorrectionHandler,
  createInvoiceCorrectionRoute,
} from "../usecases/createInvoiceCorrection";
import {
  createInvoicePaymentHandler,
  createInvoicePaymentRoute,
  createInvoicePaymentValidationHook,
} from "../usecases/createInvoicePayment";
import { deleteInvoiceHandler, deleteInvoiceRoute } from "../usecases/deleteInvoice";
import {
  deleteInvoicePaymentHandler,
  deleteInvoicePaymentRoute,
} from "../usecases/deleteInvoicePayment";
import { exportInvoicePdfHandler, exportInvoicePdfRoute } from "../usecases/exportInvoicePdf";
import { getInvoiceHandler, getInvoiceRoute } from "../usecases/getInvoice";
import { issueInvoiceHandler, issueInvoiceRoute } from "../usecases/issueInvoice";
import { listInvoicesHandler, listInvoicesRoute } from "../usecases/listInvoices";
import {
  listInvoicePaymentsHandler,
  listInvoicePaymentsRoute,
} from "../usecases/listInvoicePayments";
import {
  listPaymentSuggestionsHandler,
  listPaymentSuggestionsRoute,
} from "../usecases/listPaymentSuggestions";
import {
  updateInvoiceHandler,
  updateInvoiceRoute,
  updateInvoiceValidationHook,
} from "../usecases/updateInvoice";

const app = new OpenAPIHono();
app.openapi(listInvoicesRoute, listInvoicesHandler);
app.openapi(createInvoiceRoute, createInvoiceHandler, createInvoiceValidationHook);
app.openapi(getInvoiceRoute, getInvoiceHandler);
app.openapi(updateInvoiceRoute, updateInvoiceHandler, updateInvoiceValidationHook);
app.openapi(deleteInvoiceRoute, deleteInvoiceHandler);
app.openapi(issueInvoiceRoute, issueInvoiceHandler);
app.openapi(createInvoiceCorrectionRoute, createInvoiceCorrectionHandler);
app.openapi(exportInvoicePdfRoute, exportInvoicePdfHandler);
app.openapi(listInvoicePaymentsRoute, listInvoicePaymentsHandler);
app.openapi(
  createInvoicePaymentRoute,
  createInvoicePaymentHandler,
  createInvoicePaymentValidationHook,
);
app.openapi(deleteInvoicePaymentRoute, deleteInvoicePaymentHandler);
app.openapi(listPaymentSuggestionsRoute, listPaymentSuggestionsHandler);

export default app;
