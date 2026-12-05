/**
 * renderApiDocs.ts — OpenAPI 定義から API の閲覧ページ（HTML）を組み立てる（services/openapi）。
 *
 * スクリプトも外部の配信物も使わない静的な HTML で、タグごとに
 * オペレーション（メソッド・パス・概要・パラメータ・ボディ・応答）を
 * 折りたたみ（details）で並べ、末尾に共有スキーマの一覧を置く。
 * 定義そのものは GET /openapi.json が返すものと同じ正本で、ここは写すだけ。
 */
import { z } from "@hono/zod-openapi";

const JsonRecordSchema = z.record(z.string(), z.unknown());

const OperationSchema = z.object({
  operationId: z.string().optional(),
  summary: z.string().optional(),
  description: z.string().optional(),
  tags: z.array(z.string()).optional(),
  parameters: z
    .array(
      z.object({
        name: z.string(),
        in: z.string(),
        required: z.boolean().optional(),
        description: z.string().optional(),
        schema: JsonRecordSchema.optional(),
      }),
    )
    .optional(),
  requestBody: z
    .object({ content: z.record(z.string(), z.object({ schema: JsonRecordSchema.optional() })) })
    .optional(),
  responses: z
    .record(
      z.string(),
      z.object({
        description: z.string().optional(),
        content: z.record(z.string(), z.object({ schema: JsonRecordSchema.optional() })).optional(),
      }),
    )
    .optional(),
});

const DocumentSchema = z.object({
  info: z.object({ title: z.string(), version: z.string(), description: z.string().optional() }),
  paths: z.record(z.string(), z.record(z.string(), z.unknown())),
  components: z.object({ schemas: z.record(z.string(), JsonRecordSchema).optional() }).optional(),
});

const httpMethods = ["get", "post", "put", "delete", "patch"] as const;

const htmlEscapes: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

/** HTML に埋め込む文字列をエスケープする。 */
function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => htmlEscapes[char] ?? char);
}

/** スキーマを整形した JSON の pre ブロックにする。 */
function schemaBlock(schema: unknown): string {
  return `<pre>${escapeHtml(JSON.stringify(schema, null, 2))}</pre>`;
}

type Operation = z.infer<typeof OperationSchema>;

function renderOperation(method: string, path: string, operation: Operation): string {
  const parts: string[] = [];
  if (operation.description) parts.push(`<p>${escapeHtml(operation.description)}</p>`);
  if (operation.operationId) {
    parts.push(`<p>operationId: <code>${escapeHtml(operation.operationId)}</code></p>`);
  }
  const parameters = operation.parameters ?? [];
  if (parameters.length > 0) {
    const rows = parameters
      .map(
        (parameter) =>
          `<tr><td><code>${escapeHtml(parameter.name)}</code></td><td>${escapeHtml(parameter.in)}</td>` +
          `<td>${parameter.required ? "必須" : "任意"}</td>` +
          `<td>${escapeHtml(parameter.description ?? "")}</td></tr>`,
      )
      .join("");
    parts.push(
      `<h4>パラメータ</h4><table><tr><th>名前</th><th>場所</th><th>必須</th><th>説明</th></tr>${rows}</table>`,
    );
  }
  for (const [contentType, body] of Object.entries(operation.requestBody?.content ?? {})) {
    parts.push(
      `<h4>リクエストボディ（${escapeHtml(contentType)}）</h4>${schemaBlock(body.schema)}`,
    );
  }
  const responses = Object.entries(operation.responses ?? {});
  if (responses.length > 0) {
    parts.push("<h4>応答</h4>");
    for (const [status, response] of responses) {
      parts.push(
        `<p><strong>${escapeHtml(status)}</strong> ${escapeHtml(response.description ?? "")}</p>`,
      );
      for (const [contentType, body] of Object.entries(response.content ?? {})) {
        parts.push(`<p>${escapeHtml(contentType)}</p>${schemaBlock(body.schema)}`);
      }
    }
  }
  const summary = `<code class="m ${escapeHtml(method)}">${escapeHtml(method.toUpperCase())}</code> <code>${escapeHtml(path)}</code> ${escapeHtml(operation.summary ?? "")}`;
  return `<details><summary>${summary}</summary>${parts.join("")}</details>`;
}

const pageStyle = `
body{font-family:system-ui,sans-serif;max-width:60rem;margin:2rem auto;padding:0 1rem;color:#1a1a2e}
details{border:1px solid #d8d8e4;border-radius:6px;margin:.4rem 0;padding:.4rem .8rem}
summary{cursor:pointer}pre{background:#f4f4f8;padding:.6rem;overflow:auto;font-size:.8rem}
table{border-collapse:collapse}td,th{border:1px solid #d8d8e4;padding:.2rem .5rem;font-size:.85rem}
.m{font-weight:bold}.get{color:#0a7d3c}.post{color:#1d4ed8}.put{color:#b45309}.delete{color:#b91c1c}
`;

/** OpenAPI 定義（JSON）から閲覧ページの HTML を作る。 */
export function renderApiDocs(rawDocument: unknown): string {
  const document = DocumentSchema.parse(rawDocument);
  const byTag = new Map<string, string[]>();
  for (const [path, item] of Object.entries(document.paths)) {
    for (const method of httpMethods) {
      const parsed = OperationSchema.safeParse(item[method]);
      if (!parsed.success) continue;
      const tag = parsed.data.tags?.[0] ?? "その他";
      const rendered = renderOperation(method, path, parsed.data);
      byTag.set(tag, [...(byTag.get(tag) ?? []), rendered]);
    }
  }
  const sections = [...byTag.entries()]
    .map(([tag, operations]) => `<h2>${escapeHtml(tag)}</h2>${operations.join("")}`)
    .join("");
  const schemas = Object.entries(document.components?.schemas ?? {})
    .map(
      ([name, schema]) =>
        `<details><summary><code>${escapeHtml(name)}</code></summary>${schemaBlock(schema)}</details>`,
    )
    .join("");
  return (
    `<!doctype html><html lang="ja"><head><meta charset="utf-8">` +
    `<meta name="viewport" content="width=device-width,initial-scale=1">` +
    `<title>${escapeHtml(document.info.title)}</title><style>${pageStyle}</style></head><body>` +
    `<h1>${escapeHtml(document.info.title)} <small>v${escapeHtml(document.info.version)}</small></h1>` +
    `<p>${escapeHtml(document.info.description ?? "")}</p>` +
    `<p>定義そのもの（JSON）は <a href="/openapi.json">/openapi.json</a>。</p>` +
    `${sections}<h2>スキーマ</h2>${schemas}</body></html>`
  );
}
