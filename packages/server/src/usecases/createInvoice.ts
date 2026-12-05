/**
 * createInvoice.ts — 請求書（下書き）の作成ユースケース（usecases）。DB必須。
 */
import { createRoute, RouteHandler } from "@hono/zod-openapi";
import { requireDb, requireDbFirst } from "../lib/errors";
import { bodyValidationHook } from "../lib/validationHook";
import { ErrorSchema } from "../schemas/common";
import {
  CreateInvoiceRequestSchema,
  SingleInvoiceResponse,
  SingleInvoiceResponseSchema,
} from "../schemas/invoice";
import { createInvoiceDocument } from "../services/invoice/invoiceDocuments";

export const createInvoiceRoute = createRoute({
  method: "post",
  path: "/api/invoices",
  operationId: "createInvoice",
  tags: ["Invoices"],
  summary: "請求書（下書き）を作成（DB必須）",
  request: {
    body: {
      content: { "application/json": { schema: CreateInvoiceRequestSchema } },
      required: true,
    },
  },
  middleware: requireDbFirst,
  responses: {
    201: {
      content: { "application/json": { schema: SingleInvoiceResponseSchema } },
      description: "作成された請求書",
    },
    400: {
      content: { "application/json": { schema: ErrorSchema } },
      description: "ボディが不正",
    },
    503: {
      content: { "application/json": { schema: ErrorSchema } },
      description: "DB未設定または接続不可",
    },
  },
});

/** ボディの項目が不正なときの文言。 */
export const createInvoiceValidationHook = bodyValidationHook("請求書の入力が不正です");

export const createInvoiceHandler: RouteHandler<typeof createInvoiceRoute> = async (c) => {
  const db = requireDb();
  const body = c.req.valid("json");
  const response: SingleInvoiceResponse = { invoice: await createInvoiceDocument(db, body) };
  return c.json(response, 201);
};
