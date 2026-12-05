/**
 * linkReceipt.ts — 証憑と取引の紐付けユースケース（usecases）。DB必須。
 */
import { createRoute, RouteHandler } from "@hono/zod-openapi";
import { HTTPException } from "hono/http-exception";
import { requireDb, requireDbFirst } from "../lib/errors";
import { bodyValidationHook } from "../lib/validationHook";
import { linkReceiptRow, receiptToApi } from "../repositories/receiptRepository";
import { getTransactionRow } from "../repositories/transactionRepository";
import { ErrorSchema } from "../schemas/common";
import {
  LinkReceiptRequestSchema,
  ReceiptFileIdParamSchema,
  SingleReceiptResponse,
  SingleReceiptResponseSchema,
} from "../schemas/receipt";

export const linkReceiptRoute = createRoute({
  method: "post",
  path: "/api/receipts/{fileId}/link",
  operationId: "linkReceipt",
  tags: ["Receipts"],
  summary: "証憑を取引へ紐付ける（DB必須）",
  request: {
    params: ReceiptFileIdParamSchema,
    body: { content: { "application/json": { schema: LinkReceiptRequestSchema } }, required: true },
  },
  middleware: requireDbFirst,
  responses: {
    200: {
      content: { "application/json": { schema: SingleReceiptResponseSchema } },
      description: "紐付け後の証憑",
    },
    400: {
      content: { "application/json": { schema: ErrorSchema } },
      description: "ボディが不正",
    },
    404: {
      content: { "application/json": { schema: ErrorSchema } },
      description: "対象の取引が無い",
    },
    503: {
      content: { "application/json": { schema: ErrorSchema } },
      description: "DB未設定または接続不可",
    },
  },
});

/** ボディの項目が不正なときの文言。 */
export const linkReceiptValidationHook = bodyValidationHook("transaction_id が不正です");

export const linkReceiptHandler: RouteHandler<typeof linkReceiptRoute> = async (c) => {
  const db = requireDb();
  const { fileId } = c.req.valid("param");
  const body = c.req.valid("json");
  const transaction = await getTransactionRow(db, body.transaction_id);
  if (!transaction) {
    throw new HTTPException(404, { message: "対象の取引が見つかりません" });
  }
  const row = await linkReceiptRow(db, fileId, body.transaction_id);
  const response: SingleReceiptResponse = { receipt: row ? receiptToApi(row) : null };
  return c.json(response, 200);
};
