/**
 * registerReceipt.ts — 証憑の読み取り結果の登録ユースケース（usecases）。
 *
 * アップロード済みの領収書画像に対して、利用者側（MCP で接続した自分の
 * AI 等）が読み取った日付・金額・支払先・摘要を証憑台帳へ記録する。
 * サーバー側の読み取り・判定は行わない。本体は
 * services/receipts/registerReceipt（MCP の register_receipt と共用）。
 */
import { createRoute, RouteHandler } from "@hono/zod-openapi";
import { requireDb } from "../lib/errors";
import { ErrorSchema } from "../schemas/common";
import {
  RegisterReceiptRequestSchema,
  SingleReceiptResponse,
  SingleReceiptResponseSchema,
} from "../schemas/receipt";
import { registerReceipt } from "../services/receipts/registerReceipt";

export const registerReceiptRoute = createRoute({
  method: "post",
  path: "/api/receipts/register",
  operationId: "registerReceipt",
  tags: ["Receipts"],
  summary: "証憑の読み取り結果を登録する（利用者側で読み取った値）",
  request: {
    body: {
      required: true,
      content: { "application/json": { schema: RegisterReceiptRequestSchema } },
    },
  },
  responses: {
    200: {
      content: { "application/json": { schema: SingleReceiptResponseSchema } },
      description: "登録後の証憑",
    },
    400: {
      content: { "application/json": { schema: ErrorSchema } },
      description: "リクエストが不正",
    },
    404: {
      content: { "application/json": { schema: ErrorSchema } },
      description: "fileId のファイルが存在しない",
    },
    503: {
      content: { "application/json": { schema: ErrorSchema } },
      description: "DB未設定・ストレージ未設定",
    },
  },
});

export const registerReceiptHandler: RouteHandler<typeof registerReceiptRoute> = async (c) => {
  const db = requireDb();
  const body = c.req.valid("json");
  const receipt = await registerReceipt(db, {
    fileId: body.fileId,
    date: body.date,
    amount: body.amount,
    payee: body.payee,
    description: body.description,
    category: body.category,
  });
  const response: SingleReceiptResponse = { receipt };
  return c.json(response, 200);
};
