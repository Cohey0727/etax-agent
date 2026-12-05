/**
 * saveFilingSubmission.ts — 提出の記録（受付番号・提出日）を保存する
 * （usecases）。DB必須。
 *
 * 受付番号が記録されたら、申告ステータスの「提出済み（submitted）」を
 * 立てる（表示との連動）。受付番号を空にしても提出済みは自動では
 * 戻さない（もう一方の税目の提出で立っている場合があるため）。
 * ボディ検証はハンドラ側で行う（updateFilingStatus と同じ流儀）。
 */
import { createRoute, RouteHandler } from "@hono/zod-openapi";
import { requireDb, requireDbFirst } from "../lib/errors";
import { bodyValidationHook } from "../lib/validationHook";
import { ErrorSchema } from "../schemas/common";
import {
  FilingSubmissionResponse,
  FilingSubmissionKindParamSchema,
  SaveFilingSubmissionRequestSchema,
  SingleFilingSubmissionResponse,
  SingleFilingSubmissionResponseSchema,
} from "../schemas/filingSubmission";
import { saveFilingSubmissionRecord } from "../services/filingSubmission/filingSubmissionRecords";

export const saveFilingSubmissionRoute = createRoute({
  method: "put",
  path: "/api/filing-submissions/{year}/{kind}",
  operationId: "saveFilingSubmission",
  tags: ["FilingSubmissions"],
  summary: "提出の記録（受付番号・提出日）を保存（DB必須）",
  request: {
    params: FilingSubmissionKindParamSchema,
    body: {
      content: { "application/json": { schema: SaveFilingSubmissionRequestSchema } },
      required: true,
    },
  },
  middleware: requireDbFirst,
  responses: {
    200: {
      content: { "application/json": { schema: SingleFilingSubmissionResponseSchema } },
      description: "保存された提出の記録",
    },
    400: {
      content: { "application/json": { schema: ErrorSchema } },
      description: "year・kind またはボディが不正",
    },
    503: {
      content: { "application/json": { schema: ErrorSchema } },
      description: "DB未設定または接続不可",
    },
  },
});

/** ボディの項目が不正なときの文言。 */
export const saveFilingSubmissionValidationHook = bodyValidationHook("受付番号・提出日が不正です");

export const saveFilingSubmissionHandler: RouteHandler<typeof saveFilingSubmissionRoute> = async (
  c,
) => {
  const db = requireDb();
  const params = c.req.valid("param");
  const { year } = params;
  const body = c.req.valid("json");
  const submission: FilingSubmissionResponse = await saveFilingSubmissionRecord(
    db,
    year,
    params.kind,
    body,
  );
  const response: SingleFilingSubmissionResponse = { submission };
  return c.json(response, 200);
};
