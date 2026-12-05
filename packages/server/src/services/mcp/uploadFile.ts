/**
 * uploadFile.ts — MCP の upload_file の実行（services/mcp）。
 *
 * REST と同じ 2 段（署名付き URL の発行 → 実体の PUT）を、同じプロセスの
 * REST ルートへ内部リクエストで行う。形式・サイズ・中身の検証は REST の
 * ものがそのまま効く。ストレージが署名付き URL を外部（S3 等）で返すときは、
 * その URL へ直接 PUT する。
 */
import { z } from "@hono/zod-openapi";
import { runAsInternalRequest } from "../../lib/internalRequest";
import { registeredMcpApp } from "./mcpApp";

const PresignSchema = z.object({ fileId: z.string(), uploadUrl: z.string() });

/** 内部リクエストの失敗応答を例外にする（{ error } の文言をそのまま使う）。 */
async function failure(response: Response, fallback: string): Promise<Error> {
  const body: unknown = await response.json().catch(() => null);
  const parsed = z.object({ error: z.string() }).safeParse(body);
  return new Error(parsed.success ? parsed.data.error : fallback);
}

/** ファイルの実体をアップロードし、file_id を返す。 */
export async function uploadFileThroughRest(
  bytes: Uint8Array,
  contentType: string,
  purpose: string | undefined,
): Promise<{ file_id: string }> {
  const app = registeredMcpApp();
  const presignResponse = await runAsInternalRequest(() =>
    app.fetch(
      new Request("http://mcp.internal/api/files/presign-upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contentType, ...(purpose ? { purpose } : {}) }),
      }),
    ),
  );
  if (!presignResponse.ok) throw await failure(presignResponse, "アップロードを開始できません");
  const presign = PresignSchema.parse(await presignResponse.json());
  const init = { method: "PUT", headers: { "Content-Type": contentType }, body: new Blob([bytes]) };
  const putResponse = presign.uploadUrl.startsWith("/")
    ? await runAsInternalRequest(() =>
        app.fetch(new Request(new URL(presign.uploadUrl, "http://mcp.internal").href, init)),
      )
    : await fetch(presign.uploadUrl, init);
  if (!putResponse.ok) throw await failure(putResponse, "ファイルのアップロードに失敗しました");
  return { file_id: presign.fileId };
}
