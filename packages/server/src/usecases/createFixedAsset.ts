/**
 * createFixedAsset.ts — 固定資産の登録ユースケース（usecases）。DB必須。
 */
import { createRoute, RouteHandler } from "@hono/zod-openapi";
import { requireDb, requireDbFirst } from "../lib/errors";
import { bodyValidationHook } from "../lib/validationHook";
import { fixedAssetToApi, insertFixedAssetRow } from "../repositories/fixedAssetRepository";
import { ErrorSchema } from "../schemas/common";
import {
  CreateFixedAssetRequestSchema,
  SingleFixedAssetResponse,
  SingleFixedAssetResponseSchema,
} from "../schemas/fixedAsset";

export const createFixedAssetRoute = createRoute({
  method: "post",
  path: "/api/fixed-assets",
  operationId: "createFixedAsset",
  tags: ["FixedAssets"],
  summary: "固定資産を登録（DB必須）",
  request: {
    body: {
      content: { "application/json": { schema: CreateFixedAssetRequestSchema } },
      required: true,
    },
  },
  middleware: requireDbFirst,
  responses: {
    201: {
      content: { "application/json": { schema: SingleFixedAssetResponseSchema } },
      description: "登録された固定資産",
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
export const createFixedAssetValidationHook = bodyValidationHook("固定資産の入力が不正です");

export const createFixedAssetHandler: RouteHandler<typeof createFixedAssetRoute> = async (c) => {
  const db = requireDb();
  const body = c.req.valid("json");
  const row = await insertFixedAssetRow(db, {
    name: body.name,
    quantity: body.quantity ?? "",
    incomeType: body.income_type ?? "business",
    acquisitionDate: body.acquisition_date,
    serviceStartDate: body.service_start_date ?? null,
    cost: body.cost,
    usefulLifeYears: body.useful_life_years,
    method: body.method ?? "straight_line",
    businessRatioPercent: body.business_ratio_percent ?? 100,
    disposedDate: body.disposed_date ?? null,
  });
  const response: SingleFixedAssetResponse = { asset: row ? fixedAssetToApi(row) : null };
  return c.json(response, 201);
};
