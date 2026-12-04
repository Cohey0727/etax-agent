/**
 * classifyAccountsBatch.ts — 勘定科目の一括判定ユースケース（usecases）。
 * カード明細CSVの行など、複数行をまとめて判定する。
 * SystemOne への呼び出しが支配的にならないよう、履歴とルールで決まる行は
 * 先に確定し、残りだけを逐次 SystemOne に投げる。
 */
import { createRoute, RouteHandler } from "@hono/zod-openapi";
import {
  ClassifyAccountsBatchRequestSchema,
  ClassifyAccountsBatchResponseSchema,
} from "../schemas/classify";
import { ErrorSchema } from "../schemas/common";
import { classifyAccountsBatch } from "../services/classification/classifyAccount";
import { loadClassifyDeps } from "../services/classification/loadClassifyDeps";

export const classifyAccountsBatchRoute = createRoute({
  method: "post",
  path: "/api/classify/batch",
  operationId: "classifyAccountsBatch",
  tags: ["Classify"],
  summary: "勘定科目の一括判定",
  request: {
    body: {
      required: true,
      content: { "application/json": { schema: ClassifyAccountsBatchRequestSchema } },
    },
  },
  responses: {
    200: {
      content: { "application/json": { schema: ClassifyAccountsBatchResponseSchema } },
      description: "判定結果（入力と同じ順序）",
    },
    400: {
      content: { "application/json": { schema: ErrorSchema } },
      description: "JSONボディが不正",
    },
  },
});

export const classifyAccountsBatchHandler: RouteHandler<
  typeof classifyAccountsBatchRoute
> = async (c) => {
  const body = c.req.valid("json");
  const deps = await loadClassifyDeps();
  const results = await classifyAccountsBatch(
    body.items.map((item) => item.description),
    deps,
    c.req.raw.signal,
  );
  return c.json({ results }, 200);
};
