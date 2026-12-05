/**
 * saveTaxpayerProfile.ts — 納税者プロフィール保存ユースケース（usecases）。DB必須。
 */
import { createRoute, RouteHandler } from "@hono/zod-openapi";
import { HTTPException } from "hono/http-exception";
import { requireDb, requireDbFirst } from "../lib/errors";
import { bodyValidationHook } from "../lib/validationHook";
import { taxpayerProfileToApi, upsertTaxpayerProfileRow } from "../repositories/taxpayerRepository";
import { ErrorSchema } from "../schemas/common";
import {
  SaveTaxpayerProfileRequestSchema,
  SaveTaxpayerProfileResponse,
  SaveTaxpayerProfileResponseSchema,
  TaxpayerProfile,
  TaxpayerYearParamSchema,
} from "../schemas/taxpayer";

export const saveTaxpayerProfileRoute = createRoute({
  method: "put",
  path: "/api/taxpayer/{year}",
  operationId: "saveTaxpayerProfile",
  tags: ["Taxpayer"],
  summary: "納税者プロフィールを保存（DB必須）",
  request: {
    params: TaxpayerYearParamSchema,
    body: {
      content: { "application/json": { schema: SaveTaxpayerProfileRequestSchema } },
      required: true,
    },
  },
  middleware: requireDbFirst,
  responses: {
    200: {
      content: { "application/json": { schema: SaveTaxpayerProfileResponseSchema } },
      description: "保存された納税者プロフィール",
    },
    400: {
      content: { "application/json": { schema: ErrorSchema } },
      description: "year またはボディが不正",
    },
    503: {
      content: { "application/json": { schema: ErrorSchema } },
      description: "DB未設定または接続不可",
    },
  },
});

/** ボディの項目が不正なときの文言。 */
export const saveTaxpayerProfileValidationHook = bodyValidationHook("JSONボディが必要です");

export const saveTaxpayerProfileHandler: RouteHandler<typeof saveTaxpayerProfileRoute> = async (
  c,
) => {
  const db = requireDb();
  const { year } = c.req.valid("param");
  const body = c.req.valid("json");
  const profile: TaxpayerProfile = {
    name: body.name ?? "",
    name_kana: body.name_kana ?? "",
    zip_code: body.zip_code ?? "",
    address: body.address ?? "",
    address_line2: body.address_line2 ?? "",
    birth_date: body.birth_date ?? "",
    phone: body.phone ?? "",
    tax_office_name: body.tax_office_name ?? "",
    tax_office_code: body.tax_office_code ?? "",
    my_number: body.my_number ?? "",
    user_id: body.user_id ?? "",
    occupation: body.occupation ?? "",
    shop_name: body.shop_name ?? "",
    jan1_address: body.jan1_address ?? "",
    invoice_number: body.invoice_number ?? "",
    previous_zip_code: body.previous_zip_code ?? "",
    previous_address: body.previous_address ?? "",
  };
  const row = await upsertTaxpayerProfileRow(db, year, profile);
  if (!row) throw new HTTPException(503, { message: "納税者プロフィールを保存できませんでした" });
  const response: SaveTaxpayerProfileResponse = { taxpayer: taxpayerProfileToApi(row) };
  return c.json(response, 200);
};
