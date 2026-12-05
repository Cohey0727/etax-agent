/**
 * createInvoicePayment.ts — 入金消込の作成ユースケース（usecases）。DB必須。
 *
 * 発行済み請求書へ入金取引を紐付ける。自動推測の候補も、確定は必ず
 * このエンドポイントへの明示的な承認操作で行う（自動では確定しない）。
 * 検証と実行は services/reconciliation（MCP と共用）に集約している。
 */
import { createRoute, RouteHandler } from "@hono/zod-openapi";
import { requireDb, requireDbFirst } from "../lib/errors";
import { bodyValidationHook } from "../lib/validationHook";
import { ErrorSchema } from "../schemas/common";
import { InvoiceIdParamSchema } from "../schemas/invoice";
import {
  CreateInvoicePaymentRequestSchema,
  InvoicePaymentsResponse,
  InvoicePaymentsResponseSchema,
} from "../schemas/reconciliation";
import { applyInvoicePayment } from "../services/reconciliation/reconcileInvoice";

export const createInvoicePaymentRoute = createRoute({
  method: "post",
  path: "/api/invoices/{id}/payments",
  operationId: "createInvoicePayment",
  tags: ["Invoices"],
  summary: "請求書へ入金を消し込む（差額調整つき）（DB必須）",
  request: {
    params: InvoiceIdParamSchema,
    body: {
      content: { "application/json": { schema: CreateInvoicePaymentRequestSchema } },
      required: true,
    },
  },
  middleware: requireDbFirst,
  responses: {
    201: {
      content: { "application/json": { schema: InvoicePaymentsResponseSchema } },
      description: "消込後の一覧とサマリ",
    },
    400: {
      content: { "application/json": { schema: ErrorSchema } },
      description: "未発行、金額の範囲超過、入金取引でない等",
    },
    404: {
      content: { "application/json": { schema: ErrorSchema } },
      description: "請求書が存在しない",
    },
    503: {
      content: { "application/json": { schema: ErrorSchema } },
      description: "DB未設定または接続不可",
    },
  },
});

/** ボディの項目が不正なときの文言。 */
export const createInvoicePaymentValidationHook = bodyValidationHook("消込の入力が不正です");

export const createInvoicePaymentHandler: RouteHandler<typeof createInvoicePaymentRoute> = async (
  c,
) => {
  const db = requireDb();
  const body = c.req.valid("json");
  const { id } = c.req.valid("param");
  const response: InvoicePaymentsResponse = await applyInvoicePayment(db, {
    invoiceId: id,
    ...body,
  });
  return c.json(response, 201);
};
