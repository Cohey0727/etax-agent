/**
 * updateTransaction.ts — 取引更新ユースケース（usecases）。DB必須。
 */
import { createRoute, RouteHandler } from "@hono/zod-openapi";
import { HTTPException } from "hono/http-exception";
import { requireDb, requireDbFirst } from "../lib/errors";
import { defaultValidationMessage, validationHook } from "../lib/validationHook";
import { transactionToApi } from "../repositories/transactionRepository";
import { ErrorSchema } from "../schemas/common";
import {
  SingleTransactionResponse,
  SingleTransactionResponseSchema,
  TransactionIdParamSchema,
  UpdateTransactionRequestSchema,
} from "../schemas/transaction";
import { updateTransaction } from "../services/transactions/transactionWrites";

export const updateTransactionRoute = createRoute({
  method: "put",
  path: "/api/transactions/{id}",
  operationId: "updateTransaction",
  tags: ["Transactions"],
  summary: "取引を更新（DB必須）",
  request: {
    params: TransactionIdParamSchema,
    body: {
      content: { "application/json": { schema: UpdateTransactionRequestSchema } },
      required: true,
    },
  },
  middleware: requireDbFirst,
  responses: {
    200: {
      content: { "application/json": { schema: SingleTransactionResponseSchema } },
      description: "更新された取引",
    },
    400: {
      content: { "application/json": { schema: ErrorSchema } },
      description: "id またはボディが不正",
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

/** amount だけは型の不備を名指しし、それ以外の不備はボディ全体の不備とする。 */
export const updateTransactionValidationHook = validationHook((issuePaths, target) => {
  if (target !== "json") return defaultValidationMessage(issuePaths);
  return issuePaths.some((path) => path.split(".")[0] === "amount")
    ? "amount は数値で指定してください"
    : "JSONボディが必要です";
});

export const updateTransactionHandler: RouteHandler<typeof updateTransactionRoute> = async (c) => {
  const db = requireDb();
  const { id } = c.req.valid("param");
  const body = c.req.valid("json");
  // 画面は科目を直したときに学習履歴へ別途記録するため、ここでは記録しない。
  const result = await updateTransaction(
    db,
    id,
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
    { learn: false },
  );
  if (!result) throw new HTTPException(404, { message: "対象の取引が見つかりません" });
  const response: SingleTransactionResponse = { transaction: transactionToApi(result.transaction) };
  return c.json(response, 200);
};
