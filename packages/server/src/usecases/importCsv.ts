/**
 * importCsv.ts — CSV取込ユースケース（usecases）。
 *
 * リクエストは JSON（content / contentBase64）または生バイト（text/csv・
 * application/octet-stream）の2形式を受ける。JSON 形式では列マッピングの
 * 明示指定（mapping）も受けられる。
 * 取込の本体は services/csvImport/importCsvText（MCP と共用）。
 * DBがあれば取込履歴と取引を保存し、無ければプレビューとして返す。
 */
import { createRoute, RouteHandler } from "@hono/zod-openapi";
import { getDb } from "../lib/db";
import { errorMessage } from "../lib/errors";
import { defaultValidationMessage, validationHook } from "../lib/validationHook";
import { BinaryFileSchema, ErrorSchema } from "../schemas/common";
import {
  CsvMapping,
  ImportCsvHeadersSchema,
  ImportCsvRequestSchema,
  ImportCsvMappingError,
  ImportCsvMappingErrorSchema,
  ImportCsvMappingRequiredError,
  ImportCsvMappingRequiredErrorSchema,
  ImportCsvResponseSchema,
} from "../schemas/importCsv";
import { decodeCsvBase64, decodeCsvBytes } from "../services/csvImport/csvDecoding";
import {
  CsvMappingParseError,
  CsvMappingRequiredError,
  importCsvText,
} from "../services/csvImport/importCsvText";

export const importCsvRoute = createRoute({
  method: "post",
  path: "/api/import/csv",
  operationId: "importCsv",
  tags: ["Imports"],
  summary: "CSV取込（列マッピングは明示指定または自動判定）",
  request: {
    headers: ImportCsvHeadersSchema,
    body: {
      content: {
        "application/json": { schema: ImportCsvRequestSchema },
        "text/csv": { schema: BinaryFileSchema },
        "application/octet-stream": { schema: BinaryFileSchema },
      },
      required: true,
    },
  },
  responses: {
    200: {
      content: { "application/json": { schema: ImportCsvResponseSchema } },
      description: "取込結果（DBが無ければプレビュー）",
    },
    400: {
      content: { "application/json": { schema: ErrorSchema } },
      description: "リクエストまたはCSVが不正",
    },
    422: {
      content: {
        "application/json": {
          schema: ImportCsvMappingErrorSchema.or(ImportCsvMappingRequiredErrorSchema),
        },
      },
      description: "マッピングは決まったがパースに失敗、またはマッピングの明示指定が必要",
    },
  },
});

/** JSON 形式の不備の文言（列マッピングの形式と、CSV の中身の欠落を分けて伝える）。 */
export const importCsvValidationHook = validationHook((issuePaths, target) => {
  if (target !== "json") return defaultValidationMessage(issuePaths);
  if (issuePaths.some((path) => path.split(".")[0] === "mapping")) {
    return "mapping（列マッピング）の形式が不正です";
  }
  return "content（CSV文字列）または contentBase64 が必要です";
});

export const importCsvHandler: RouteHandler<typeof importCsvRoute> = async (c) => {
  const contentType = c.req.header("content-type") ?? "";
  let filename = "upload.csv";
  let sourceName = "";
  let mapping: CsvMapping | undefined;
  let decoded: { text: string; encoding: string };

  try {
    const body = c.req.valid("json");
    // JSON 形式なら検証済みのオブジェクト、生バイト形式ならバリデータは中身を読まない。
    if (contentType.includes("application/json") && typeof body === "object") {
      filename = body.filename ?? filename;
      sourceName = body.sourceName ?? sourceName;
      mapping = body.mapping;
      decoded =
        body.contentBase64 !== undefined
          ? decodeCsvBase64(body.contentBase64)
          : { text: body.content ?? "", encoding: "utf-8" };
    } else {
      // 生バイト（text/csv 等）: Shift_JIS の可能性があるのでバイト列のまま受けてデコードする
      const buf = await c.req.arrayBuffer();
      const headerName = c.req.valid("header")["x-filename"];
      if (headerName) {
        try {
          filename = decodeURIComponent(headerName);
        } catch {
          filename = headerName;
        }
      }
      decoded = decodeCsvBytes(new Uint8Array(buf));
    }
  } catch (e) {
    return c.json({ error: `リクエストの読み取りに失敗しました: ${errorMessage(e)}` }, 400);
  }

  try {
    const response = await importCsvText(getDb(), { ...decoded, filename, sourceName, mapping });
    return c.json(response, 200);
  } catch (e) {
    if (e instanceof CsvMappingRequiredError) {
      const response: ImportCsvMappingRequiredError = {
        error: e.message,
        headers: e.headers,
        sampleRows: e.sampleRows,
      };
      return c.json(response, 422);
    }
    if (e instanceof CsvMappingParseError) {
      const response: ImportCsvMappingError = {
        error: e.message,
        mapping: e.mapping,
        mappingSource: e.mappingSource,
      };
      return c.json(response, 422);
    }
    throw e;
  }
};
