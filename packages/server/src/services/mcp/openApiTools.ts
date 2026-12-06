/**
 * openApiTools.ts — OpenAPI 定義からの MCP ツールの自動生成と実行（services/mcp）。
 *
 * 「全 API = OpenAPI = MCP」の MCP 側。除外リスト（mcpExcludedOperations）に
 * ない全オペレーションを、次の規則で MCP ツールにする。手書きの定義は持たない。
 *   - ツール名: operationId の snake_case（例: createInvoice → create_invoice）
 *   - 説明: オペレーションの summary / description
 *   - 入力スキーマ: パス・クエリのパラメータと JSON ボディのプロパティを
 *     1つのオブジェクトにまとめたもの（$ref は展開する）
 *   - 実行: 引数を REST のリクエストに戻し、同じプロセスの REST ルートを
 *     内部リクエストで呼ぶ。バリデーション・認証後の各種ゲート・プランの制限・
 *     エラー形式は REST と同じものがそのまま効く。ファイルの応答は
 *     content_base64 で返す。
 */
import { z } from "@hono/zod-openapi";
import { runAsInternalRequest } from "../../lib/internalRequest";
import { registeredMcpApp } from "./mcpApp";
import { McpToolDef, McpToolResult } from "./mcpToolKit";

/** MCP で提供しない operationId（理由は docs/gaps.md の G13）。 */
export const mcpExcludedOperations: ReadonlySet<string> = new Set([
  // 認証の入口系（セッション確立と本人の操作のための入口）
  "authRegister",
  "authLogin",
  "authLogout",
  "authMe",
  "authAnonymous",
  "authLinkAccount",
  "authConfig",
  "authVerifyEmail",
  "authMagicLinkRequest",
  "authMagicLinkConsume",
  "authPasswordResetRequest",
  "authPasswordResetConsume",
  "authTotpSetup",
  "authTotpEnable",
  "authTotpDisable",
  "authLoginTotp",
  "authOAuthStart",
  "authOAuthCallback",
  // API キー管理（権限昇格にあたるため意図的にツール化しない）
  "authCreateApiKey",
  "authClaimInitialApiKey",
  "authDismissInitialApiKey",
  "authListApiKeys",
  "authRevokeApiKey",
  // 課金（ブラウザ遷移の開始と Stripe からの受け口）
  "createBillingCheckout",
  "stripeWebhook",
  // MCP 自体の案内
  "getMcpInfo",
  // 署名付き URL の発行。MCP には実体を直接渡す upload_file がある
  "presignUploadFile",
]);

const JsonRecordSchema = z.record(z.string(), z.unknown());
type JsonRecord = z.infer<typeof JsonRecordSchema>;

const ParameterSchema = z.object({
  name: z.string(),
  in: z.string(),
  required: z.boolean().optional(),
  description: z.string().optional(),
  schema: JsonRecordSchema.optional(),
});

const OperationSchema = z.object({
  operationId: z.string(),
  summary: z.string().optional(),
  description: z.string().optional(),
  parameters: z.array(ParameterSchema).optional(),
  requestBody: z
    .object({ content: z.record(z.string(), z.object({ schema: JsonRecordSchema.optional() })) })
    .optional(),
  responses: z.record(z.string(), z.object({ content: JsonRecordSchema.optional() })),
});

const DocumentSchema = z.object({
  paths: z.record(z.string(), z.record(z.string(), z.unknown())),
  components: z.object({ schemas: z.record(z.string(), JsonRecordSchema) }),
});

const httpMethods = ["get", "post", "put", "delete", "patch"] as const;

/** 生成したツール1件の定義と、REST への戻し方。 */
interface GeneratedTool {
  def: McpToolDef;
  method: string;
  /** パスのテンプレート（例: /api/invoices/{id}）。 */
  path: string;
  pathParams: ReadonlySet<string>;
  queryParams: ReadonlySet<string>;
  /** JSON ボディを受けるか。受けるなら、パス・クエリ以外の引数がボディになる。 */
  hasBody: boolean;
  /** 成功応答がファイル（JSON 以外）か。 */
  returnsFile: boolean;
}

/** operationId から MCP のツール名（snake_case）を作る。 */
export function toolNameFromOperationId(operationId: string): string {
  return operationId.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase();
}

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** $ref を展開した JSON Schema を返す（循環は打ち切る）。 */
function resolveSchema(
  value: unknown,
  schemas: Record<string, JsonRecord>,
  seen: readonly string[] = [],
): unknown {
  if (Array.isArray(value)) return value.map((item) => resolveSchema(item, schemas, seen));
  if (!isRecord(value)) return value;
  const ref = value["$ref"];
  if (typeof ref === "string") {
    const name = ref.split("/").at(-1) ?? "";
    const target = schemas[name];
    if (!target || seen.includes(name)) return {};
    return resolveSchema(target, schemas, [...seen, name]);
  }
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [key, resolveSchema(item, schemas, seen)]),
  );
}

/** allOf を含むオブジェクトのスキーマを、プロパティと必須の一覧に畳む。 */
function objectParts(schema: unknown): { properties: JsonRecord; required: string[] } {
  if (!isRecord(schema)) return { properties: {}, required: [] };
  const properties: JsonRecord = isRecord(schema["properties"]) ? { ...schema["properties"] } : {};
  const required = Array.isArray(schema["required"])
    ? schema["required"].filter((name): name is string => typeof name === "string")
    : [];
  const allOf = Array.isArray(schema["allOf"]) ? schema["allOf"] : [];
  for (const part of allOf) {
    const inner = objectParts(part);
    Object.assign(properties, inner.properties);
    required.push(...inner.required);
  }
  return { properties, required };
}

function buildTool(
  method: string,
  path: string,
  operation: z.infer<typeof OperationSchema>,
  schemas: Record<string, JsonRecord>,
): GeneratedTool {
  const properties: JsonRecord = {};
  const required: string[] = [];
  const pathParams = new Set<string>();
  const queryParams = new Set<string>();
  for (const parameter of operation.parameters ?? []) {
    if (parameter.in !== "path" && parameter.in !== "query") continue;
    const schema = resolveSchema(parameter.schema ?? {}, schemas);
    properties[parameter.name] = {
      ...(isRecord(schema) ? schema : {}),
      ...(parameter.description ? { description: parameter.description } : {}),
    };
    if (parameter.required || parameter.in === "path") required.push(parameter.name);
    (parameter.in === "path" ? pathParams : queryParams).add(parameter.name);
  }
  const bodySchema = operation.requestBody?.content["application/json"]?.schema;
  if (bodySchema) {
    const body = objectParts(resolveSchema(bodySchema, schemas));
    Object.assign(properties, body.properties);
    required.push(...body.required);
  }
  const returnsFile = Object.entries(operation.responses).some(
    ([status, response]) =>
      status.startsWith("2") &&
      response.content !== undefined &&
      !("application/json" in response.content),
  );
  const description = [operation.summary, operation.description]
    .filter((text): text is string => text !== undefined && text !== "")
    .join("\n");
  return {
    def: {
      name: toolNameFromOperationId(operation.operationId),
      description: returnsFile
        ? `${description}\n結果のファイルは content_base64（Base64）で返す。`
        : description,
      inputSchema: { type: "object", properties, required: [...new Set(required)] },
    },
    method: method.toUpperCase(),
    path,
    pathParams,
    queryParams,
    hasBody: bodySchema !== undefined,
    returnsFile,
  };
}

let cachedTools: Map<string, GeneratedTool> | undefined;

/** OpenAPI 定義から生成したツール（ツール名 → 定義と戻し方）。初回に生成して使い回す。 */
function generatedTools(): Map<string, GeneratedTool> {
  if (cachedTools) return cachedTools;
  const document = DocumentSchema.parse(registeredMcpApp().openApiDocument());
  const tools = new Map<string, GeneratedTool>();
  for (const [path, item] of Object.entries(document.paths)) {
    for (const method of httpMethods) {
      const parsed = OperationSchema.safeParse(item[method]);
      if (!parsed.success || mcpExcludedOperations.has(parsed.data.operationId)) continue;
      const tool = buildTool(method, path, parsed.data, document.components.schemas);
      if (tools.has(tool.def.name)) {
        throw new Error(`MCP ツール名が重複しています: ${tool.def.name}`);
      }
      tools.set(tool.def.name, tool);
    }
  }
  cachedTools = tools;
  return tools;
}

/** 生成したツールの定義一覧。 */
export function generatedToolDefs(): McpToolDef[] {
  return [...generatedTools().values()].map((tool) => tool.def);
}

/** 生成したツールが REST で呼ぶメソッドとパス（権限の判定用）。生成していない名前は undefined。 */
export function generatedToolRoute(name: string): { method: string; path: string } | undefined {
  const tool = generatedTools().get(name);
  return tool && { method: tool.method, path: tool.path };
}

/** エラー応答の文言。{ error } 以外の形（入力不備の詳細など）は JSON のまま返す。 */
function errorText(status: number, body: string): string {
  try {
    const parsed: unknown = JSON.parse(body);
    if (isRecord(parsed) && typeof parsed["error"] === "string") {
      const extra = Object.keys(parsed).length > 1;
      return extra ? `Error (HTTP ${status}): ${body}` : `Error: ${parsed["error"]}`;
    }
  } catch {
    // JSON でない応答は本文をそのまま返す
  }
  return `Error (HTTP ${status}): ${body}`;
}

/** ファイル応答を {filename, content_type, content_base64} にする。 */
async function fileResult(response: Response): Promise<McpToolResult> {
  const disposition = response.headers.get("content-disposition") ?? "";
  const filename = /filename="?([^";]+)"?/.exec(disposition)?.[1];
  const bytes = Buffer.from(await response.arrayBuffer());
  const result = {
    ...(filename ? { filename } : {}),
    content_type: response.headers.get("content-type") ?? "application/octet-stream",
    content_base64: bytes.toString("base64"),
  };
  return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
}

/** 生成したツールを実行する。引数を REST のリクエストに戻して内部で呼ぶ。 */
export async function callGeneratedTool(
  name: string,
  args: Record<string, unknown>,
): Promise<McpToolResult | undefined> {
  const tool = generatedTools().get(name);
  if (!tool) return undefined;
  let path = tool.path;
  for (const param of tool.pathParams) {
    const value = args[param];
    if (value === undefined || value === null) {
      return { content: [{ type: "text", text: `Error: ${param} が必要です` }], isError: true };
    }
    path = path.replace(`{${param}}`, encodeURIComponent(String(value)));
  }
  const url = new URL(path, "http://mcp.internal");
  for (const param of tool.queryParams) {
    const value = args[param];
    if (value === undefined || value === null) continue;
    for (const item of Array.isArray(value) ? value : [value]) {
      url.searchParams.append(param, String(item));
    }
  }
  const body = Object.fromEntries(
    Object.entries(args).filter(([key]) => !tool.pathParams.has(key) && !tool.queryParams.has(key)),
  );
  const request = tool.hasBody
    ? new Request(url.href, {
        method: tool.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
    : new Request(url.href, { method: tool.method });
  const response = await runAsInternalRequest(() => registeredMcpApp().fetch(request));
  if (!response.ok) {
    return {
      content: [{ type: "text", text: errorText(response.status, await response.text()) }],
      isError: true,
    };
  }
  if (tool.returnsFile) return fileResult(response);
  return { content: [{ type: "text", text: await response.text() }] };
}
