/**
 * updateFilingStatus.ts — 申告ステータス更新ユースケース（usecases）。DB必須。
 */
import { createRoute, RouteHandler } from "@hono/zod-openapi";
import { requireDb, requireDbFirst } from "../lib/errors";
import { bodyValidationHook } from "../lib/validationHook";
import { FilingStatusPatch } from "../repositories/filingStatusRepository";
import { ErrorSchema } from "../schemas/common";
import {
  FilingStatusYearParamSchema,
  SingleFilingStatusResponse,
  SingleFilingStatusResponseSchema,
  UpdateFilingStatusRequestSchema,
} from "../schemas/filingStatus";
import { saveFilingStatus } from "../services/filingStatus/saveFilingStatus";

export const updateFilingStatusRoute = createRoute({
  method: "put",
  path: "/api/filing-status/{year}",
  operationId: "updateFilingStatus",
  tags: ["FilingStatus"],
  summary: "申告ステータスを更新（DB必須）",
  request: {
    params: FilingStatusYearParamSchema,
    body: {
      content: { "application/json": { schema: UpdateFilingStatusRequestSchema } },
      required: true,
    },
  },
  middleware: requireDbFirst,
  responses: {
    200: {
      content: { "application/json": { schema: SingleFilingStatusResponseSchema } },
      description: "更新された申告ステータス",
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
export const updateFilingStatusValidationHook = bodyValidationHook("JSONボディが必要です");

export const updateFilingStatusHandler: RouteHandler<typeof updateFilingStatusRoute> = async (
  c,
) => {
  const db = requireDb();
  const { year } = c.req.valid("param");
  const body = c.req.valid("json");
  const patch: FilingStatusPatch = {};
  if (body.confirmed !== undefined) patch.confirmed = body.confirmed;
  if (body.calculated !== undefined) patch.calculated = body.calculated;
  if (body.submitted !== undefined) patch.submitted = body.submitted;
  const response: SingleFilingStatusResponse = { status: await saveFilingStatus(db, year, patch) };
  return c.json(response, 200);
};
