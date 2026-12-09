/**
 * mcpContract.test.ts — OpenAPI と MCP ツールの対応契約。
 *
 * MCP ツールは OpenAPI 定義から自動生成する（docs/gaps.md の G1）。ここでは
 * 生成の規則が保たれていることを固定する:
 *   - 全 operationId が「ツールとして生成される」か「除外リスト入り」のどちらか
 *     であること（除外リストは台帳 G13 と一致させる）
 *   - ツール名は operationId の snake_case で、重複しないこと
 *   - ツールの入力項目が、REST のパス・クエリ・ボディのプロパティを過不足なく含むこと
 *   - 手書きの MCP 専用ツールは、このファイルの専用リストに固定する
 *     （生成ツールと名前が重ならない）
 *
 * 新しいオペレーションは何も足さなくてもツールになる。除外する場合と、MCP 専用
 * ツールを足す場合は、このファイルの該当リストも更新する。
 */
import { beforeAll, describe, expect, test } from "bun:test";
import { mcpExcludedOperations, toolNameFromOperationId } from "../src/services/mcp/openApiTools";
import { listMcpTools, mcpOnlyToolDefs } from "../src/services/mcp/mcpTools";

process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? "postgres://etax:etax@127.0.0.1:5432/etaxagent_test";
process.env.ETAX_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");

type AppFetch = (req: Request) => Promise<Response>;
let appFetch: AppFetch;

beforeAll(async () => {
  const mod = await import("../src/index");
  appFetch = mod.default.fetch as AppFetch;
});

/** MCP で提供しない operationId（台帳 G13 の除外リストと一致させること） */
const expectedExcludedOperations = [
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
  // 署名付き URL の発行（MCP には実体を直接渡す upload_file がある）
  "presignUploadFile",
];

/**
 * 対応する REST オペレーションを持たない MCP 専用ツール（手書き）。
 *   - 帳簿DBの取引を読む集計・税額計算・申告書類の出力（REST は取引を引数で受ける）
 *   - 読み取りの補助
 *   - ファイル実体のアップロード（署名付き URL の発行と PUT を 1 回で行う）
 */
const expectedMcpOnlyTools = [
  "aggregate_year",
  "amendment_delta",
  "consumption_tax",
  "export_ledger_return_pdf",
  "export_ledger_xtx",
  "furusato_limit",
  "get_transaction",
  "get_trial_balance",
  "income_tax",
  "list_account_master",
  "monthly_breakdown",
  "search_tax_knowledge",
  "upload_file",
];

interface OpenApiOperation {
  operationId?: string;
  parameters?: { name: string; in: string; required?: boolean }[];
  requestBody?: { content?: Record<string, { schema?: JsonSchema }> };
}

type JsonSchema = {
  $ref?: string;
  properties?: Record<string, JsonSchema>;
  required?: string[];
  allOf?: JsonSchema[];
};

interface OpenApiDoc {
  paths: Record<string, Record<string, OpenApiOperation>>;
  components?: { schemas?: Record<string, JsonSchema> };
}

function resolveRef(doc: OpenApiDoc, schema: JsonSchema): JsonSchema {
  if (!schema.$ref) return schema;
  const name = schema.$ref.split("/").pop() ?? "";
  return doc.components?.schemas?.[name] ?? {};
}

function collectProps(
  doc: OpenApiDoc,
  schema: JsonSchema,
  into: { props: Set<string>; required: Set<string> },
): void {
  const resolved = resolveRef(doc, schema);
  for (const key of Object.keys(resolved.properties ?? {})) into.props.add(key);
  for (const key of resolved.required ?? []) into.required.add(key);
  for (const sub of resolved.allOf ?? []) collectProps(doc, sub, into);
}

interface Operation {
  inputs: Set<string>;
  required: Set<string>;
}

async function loadOperations(): Promise<Map<string, Operation>> {
  const res = await appFetch(new Request("http://localhost/openapi.json"));
  expect(res.status).toBe(200);
  const doc = (await res.json()) as OpenApiDoc;
  const operations = new Map<string, Operation>();
  for (const methods of Object.values(doc.paths)) {
    for (const operation of Object.values(methods)) {
      if (!operation.operationId) continue;
      const inputs = new Set<string>();
      const required = new Set<string>();
      for (const parameter of operation.parameters ?? []) {
        // ヘッダ（生バイト取込のファイル名）は JSON ボディで受けるツールには出さない
        if (parameter.in !== "path" && parameter.in !== "query") continue;
        inputs.add(parameter.name);
        if (parameter.in === "path" || parameter.required) required.add(parameter.name);
      }
      const bodySchema = operation.requestBody?.content?.["application/json"]?.schema;
      if (bodySchema) {
        const collected = { props: new Set<string>(), required: new Set<string>() };
        collectProps(doc, bodySchema, collected);
        for (const prop of collected.props) inputs.add(prop);
        for (const prop of collected.required) required.add(prop);
      }
      operations.set(operation.operationId, { inputs, required });
    }
  }
  return operations;
}

describe("OpenAPI と MCP の対応契約", () => {
  test("除外リストは台帳 G13 の一覧と一致する", () => {
    expect([...mcpExcludedOperations].sort()).toEqual([...expectedExcludedOperations].sort());
  });

  test("全 operationId が、ツールとして生成されるか除外リスト入りのどちらかになる", async () => {
    const operations = await loadOperations();
    const toolNames = new Set(listMcpTools().map((tool) => tool.name));
    for (const operationId of operations.keys()) {
      const generated = toolNames.has(toolNameFromOperationId(operationId));
      expect(generated !== mcpExcludedOperations.has(operationId), operationId).toBe(true);
    }
    for (const excluded of mcpExcludedOperations) {
      expect(operations.has(excluded), excluded).toBe(true);
    }
  });

  test("ツール名は重複せず、全ツールが説明と object の入力スキーマを持つ", () => {
    const tools = listMcpTools();
    const names = tools.map((tool) => tool.name);
    expect(new Set(names).size).toBe(names.length);
    for (const tool of tools) {
      expect(tool.description, tool.name).not.toBe("");
      expect(tool.inputSchema.type, tool.name).toBe("object");
    }
  });

  test("手書きの MCP 専用ツールは専用リストと一致し、生成ツールと重ならない", async () => {
    expect(mcpOnlyToolDefs.map((tool) => tool.name).sort()).toEqual(
      [...expectedMcpOnlyTools].sort(),
    );
    const operations = await loadOperations();
    const generatedNames = new Set(
      [...operations.keys()]
        .filter((operationId) => !mcpExcludedOperations.has(operationId))
        .map(toolNameFromOperationId),
    );
    for (const name of expectedMcpOnlyTools) {
      expect(generatedNames.has(name), name).toBe(false);
    }
    expect(listMcpTools().length).toBe(generatedNames.size + expectedMcpOnlyTools.length);
  });

  test("生成ツールの入力項目は REST のパス・クエリ・ボディのプロパティと一致する", async () => {
    const operations = await loadOperations();
    const toolByName = new Map(listMcpTools().map((tool) => [tool.name, tool]));
    for (const [operationId, operation] of operations) {
      if (mcpExcludedOperations.has(operationId)) continue;
      const tool = toolByName.get(toolNameFromOperationId(operationId));
      expect(tool, operationId).toBeDefined();
      if (!tool) continue;
      expect(Object.keys(tool.inputSchema.properties).sort(), operationId).toEqual(
        [...operation.inputs].sort(),
      );
      for (const requiredInput of operation.required) {
        expect(tool.inputSchema.required ?? [], operationId).toContain(requiredInput);
      }
    }
  });
});
