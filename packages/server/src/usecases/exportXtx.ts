/**
 * exportXtx.ts — e-Tax 申告等データ（XTX）出力ユースケース（usecases）。
 * 計算・組み立て・公式 XSD 検証は services/etax/generateIncomeTaxXtx が行い、
 * 入力の不備とスキーマ違反は 400 で返す（検証できない場合は xsd_warning として
 * 理由を返す）。DB は必須でなく、fixed_assets を省いたときだけ、DB があれば
 * 固定資産台帳から減価償却明細を載せる（MCP の export_ledger_xtx と同じ）。
 */
import { createRoute, RouteHandler } from "@hono/zod-openapi";
import { generateIncomeTaxXtx } from "../services/etax/generateIncomeTaxXtx";
import { getDb } from "../lib/db";
import { depreciationFromLedger, incomeTaxXtxRequestFromWire } from "../services/etax/xtxInputs";
import {
  ExportXtxRequestSchema,
  ExportXtxResponse,
  ExportXtxResponseSchema,
} from "../schemas/etax";
import { ErrorSchema } from "../schemas/common";

export const exportXtxRoute = createRoute({
  method: "post",
  path: "/api/etax/export-xtx",
  operationId: "exportXtx",
  tags: ["Etax"],
  summary:
    "e-Tax 申告等データ（XTX）の出力（DB不要。fixed_assets を省くと DB の固定資産台帳を使う）",
  request: {
    body: {
      required: true,
      content: { "application/json": { schema: ExportXtxRequestSchema } },
    },
  },
  responses: {
    200: {
      content: { "application/json": { schema: ExportXtxResponseSchema } },
      description: "XTXファイル名と内容",
    },
    400: {
      content: { "application/json": { schema: ErrorSchema } },
      description: "リクエストが不正、または対応外の年分",
    },
  },
});

export const exportXtxHandler: RouteHandler<typeof exportXtxRoute> = async (c) => {
  const body = c.req.valid("json");
  const request = incomeTaxXtxRequestFromWire(body);
  const db = body.fixed_assets === undefined ? getDb() : null;
  const generated = await generateIncomeTaxXtx(
    db
      ? { ...request, depreciation: await depreciationFromLedger(db, request.filing.year) }
      : request,
  );
  const response: ExportXtxResponse = {
    filename: generated.filename,
    xtx: generated.xtx,
    xsd_warning: generated.xsdWarning,
  };
  return c.json(response, 200);
};
