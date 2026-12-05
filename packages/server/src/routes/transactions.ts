/**
 * transactions.ts — 取引ルートの登録（routes: 登録のみ、ロジックは持たない）。
 */
import { OpenAPIHono } from "@hono/zod-openapi";
import { validationHook } from "../lib/validationHook";
import {
  createTransactionHandler,
  createTransactionRoute,
  createTransactionValidationHook,
} from "../usecases/createTransaction";
import { deleteTransactionHandler, deleteTransactionRoute } from "../usecases/deleteTransaction";
import { exportLedgerPdfHandler, exportLedgerPdfRoute } from "../usecases/exportLedgerPdf";
import {
  getTransactionHistoryHandler,
  getTransactionHistoryRoute,
} from "../usecases/getTransactionHistory";
import { listTransactionsHandler, listTransactionsRoute } from "../usecases/listTransactions";
import {
  listTransactionHistoryHandler,
  listTransactionHistoryRoute,
} from "../usecases/listTransactionHistory";
import {
  replaceYearTransactionsHandler,
  replaceYearTransactionsRoute,
  replaceYearTransactionsValidationHook,
} from "../usecases/replaceYearTransactions";
import {
  updateTransactionHandler,
  updateTransactionRoute,
  updateTransactionValidationHook,
} from "../usecases/updateTransaction";

const app = new OpenAPIHono();
app.openapi(listTransactionsRoute, listTransactionsHandler);
app.openapi(
  exportLedgerPdfRoute,
  exportLedgerPdfHandler,
  validationHook(() => "year には対象年（西暦）を指定してください"),
);
app.openapi(createTransactionRoute, createTransactionHandler, createTransactionValidationHook);
app.openapi(
  replaceYearTransactionsRoute,
  replaceYearTransactionsHandler,
  replaceYearTransactionsValidationHook,
);
app.openapi(updateTransactionRoute, updateTransactionHandler, updateTransactionValidationHook);
app.openapi(deleteTransactionRoute, deleteTransactionHandler);
app.openapi(getTransactionHistoryRoute, getTransactionHistoryHandler);
app.openapi(listTransactionHistoryRoute, listTransactionHistoryHandler);

export default app;
