/**
 * getReceiptHistory.ts — 証憑の変更履歴取得ユースケース（usecases）。DB必須。
 *
 * 電子帳簿保存法・電子取引データ保存の訂正・削除履歴を証憑側から参照する
 * ための読み取り専用エンドポイント。履歴は新しい順に返す。
 * 対象の証憑が無い（他テナントのものを含む）場合は空の一覧を返す。
 */
import { createRoute, RouteHandler } from "@hono/zod-openapi";
import { requireDb } from "../lib/errors";
import {
  getReceiptRow,
  listReceiptHistoryRows,
  receiptHistoryToApi,
} from "../repositories/receiptRepository";
import { ErrorSchema } from "../schemas/common";
import {
  ListReceiptHistoryResponse,
  ListReceiptHistoryResponseSchema,
  ReceiptIdParamSchema,
} from "../schemas/receipt";

export const getReceiptHistoryRoute = createRoute({
  method: "get",
  path: "/api/receipts/{id}/history",
  operationId: "getReceiptHistory",
  tags: ["Receipts"],
  summary: "証憑の変更履歴を取得（DB必須）",
  request: { params: ReceiptIdParamSchema },
  responses: {
    200: {
      content: { "application/json": { schema: ListReceiptHistoryResponseSchema } },
      description: "証憑の変更履歴（新しい順）",
    },
    400: {
      content: { "application/json": { schema: ErrorSchema } },
      description: "id が不正",
    },
    503: {
      content: { "application/json": { schema: ErrorSchema } },
      description: "DB未設定または接続不可",
    },
  },
});

export const getReceiptHistoryHandler: RouteHandler<
  typeof getReceiptHistoryRoute
> = async (c) => {
  const db = requireDb();
  const { id } = c.req.valid("param");
  const receipt = await getReceiptRow(db, id);
  const rows = receipt ? await listReceiptHistoryRows(db, id) : [];
  const response: ListReceiptHistoryResponse = {
    count: rows.length,
    history: rows.map(receiptHistoryToApi),
  };
  return c.json(response, 200);
};
