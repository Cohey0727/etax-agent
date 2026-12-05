/**
 * createTransaction.ts — 取引登録ユースケース（usecases）。DB必須。
 */
import { createRoute, RouteHandler } from "@hono/zod-openapi";
import { requireDb, requireDbFirst } from "../lib/errors";
import { defaultValidationMessage, validationHook } from "../lib/validationHook";
import { transactionToApi } from "../repositories/transactionRepository";
import { ErrorSchema } from "../schemas/common";
import {
  CreateTransactionRequestSchema,
  SingleTransactionResponse,
  SingleTransactionResponseSchema,
} from "../schemas/transaction";
import { createTransaction } from "../services/transactions/transactionWrites";

export const createTransactionRoute = createRoute({
  method: "post",
  path: "/api/transactions",
  operationId: "createTransaction",
  tags: ["Transactions"],
  summary: "取引を登録（DB必須）",
  request: {
    body: {
      content: { "application/json": { schema: CreateTransactionRequestSchema } },
      required: true,
    },
  },
  middleware: requireDbFirst,
  responses: {
    201: {
      content: { "application/json": { schema: SingleTransactionResponseSchema } },
      description: "登録された取引",
    },
    400: {
      content: { "application/json": { schema: ErrorSchema } },
      description: "ボディ・日付・金額が不正",
    },
    503: {
      content: { "application/json": { schema: ErrorSchema } },
      description: "DB未設定または接続不可",
    },
  },
});

/** amount だけは型の不備を名指しし、それ以外の不備はボディ全体の不備とする。 */
export const createTransactionValidationHook = validationHook((issuePaths, target) => {
  if (target !== "json") return defaultValidationMessage(issuePaths);
  return issuePaths.some((path) => path.split(".")[0] === "amount")
    ? "amount は数値で指定してください"
    : "JSONボディが必要です";
});

export const createTransactionHandler: RouteHandler<typeof createTransactionRoute> = async (c) => {
  const db = requireDb();
  const body = c.req.valid("json");
  // 画面は科目の確定時に学習履歴へ別途記録するため、ここでは記録しない。
  const { transaction } = await createTransaction(
    db,
    {
      date: body.date,
      fiscalYear: body.fiscal_year,
      description: body.description,
      counterparty: body.counterparty,
      amount: body.amount,
      account: body.account,
      category: body.category,
      incomeType: body.income_type,
      taxCategory: body.tax_category,
      businessRatioPercent: body.business_ratio_percent,
      businessRatioBasis: body.business_ratio_basis,
    },
    { learn: false, receiptFileIds: body.receipt_file_ids },
  );
  const response: SingleTransactionResponse = { transaction: transactionToApi(transaction) };
  return c.json(response, 201);
};
