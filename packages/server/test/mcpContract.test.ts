/**
 * mcpContract.test.ts — OpenAPI の operationId 集合と MCP ツール集合の
 * 対応を固定する契約テスト。
 *
 * docs/gaps.md の G1（1:1 対応の担保）の範囲を、次まで広げる:
 *   - 全 operationId が「対応ツールあり」か「MCP 除外リスト入り」の
 *     どちらかであること（台帳 G13 の除外リストと一致すること）
 *   - 全 MCP ツールが「対応 operationId あり」か「MCP のみリスト入り」の
 *     どちらかであること
 *   - 対応ペアの入力項目（パス・クエリ・ボディのプロパティ名）の対応が、
 *     名前変換（camelCase → snake_case）と明示した別名・例外リストの
 *     範囲で一致すること。REST 側の必須入力は、例外リストに無い限り
 *     ツール側にも存在すること
 *
 * 例外はすべてこのファイルに明示する。新しい operation やツールを
 * 足したら、この対応表も更新しないとテストが落ちる。
 */
import { beforeAll, describe, expect, test } from "bun:test";
import { mcpToolDefs } from "../src/services/mcp/mcpTools";

process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? "postgres://etax:etax@127.0.0.1:5432/etaxagent_test";
process.env.ETAX_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");

type AppFetch = (req: Request) => Promise<Response>;
let appFetch: AppFetch;

beforeAll(async () => {
  const mod = await import("../src/index");
  appFetch = mod.default.fetch as AppFetch;
});

/** operationId → 対応する MCP ツール名（統合ツールは複数 operation が同じツールを指す） */
const operationToTool: Record<string, string> = {
  analyzeReceipt: "analyze_receipt",
  attachFilingReceipt: "attach_filing_receipt",
  attachFixedAssetImage: "attach_fixed_asset_image",
  calculateAggregate: "aggregate_year",
  calculateAmendment: "amendment_delta",
  calculateConsumption: "consumption_tax",
  calculateIncomeTax: "income_tax",
  calculateTrialBalance: "get_trial_balance",
  classifyAccount: "classify_account",
  classifyAccountsBatch: "classify_batch",
  createFilingSnapshot: "create_filing_snapshot",
  createFixedAsset: "register_fixed_asset",
  createInvoice: "create_invoice",
  createInvoiceCorrection: "create_invoice_correction",
  createInvoicePayment: "create_invoice_payment",
  createTransaction: "add_transaction",
  deleteFilingSubmission: "delete_filing_submission",
  deleteFixedAsset: "delete_fixed_asset",
  deleteInvoice: "delete_invoice",
  deleteInvoicePayment: "delete_invoice_payment",
  deleteTransaction: "delete_transaction",
  detachFixedAssetImage: "detach_fixed_asset_image",
  exportBlueReturnPdf: "export_blue_return_pdf",
  exportConsumptionXtx: "export_consumption_xtx",
  exportDomicilePdf: "export_domicile_change_pdf",
  exportInvoicePdf: "get_invoice_pdf",
  exportLedgerPdf: "export_ledger_pdf",
  exportOpeningNoticePdf: "export_opening_notice_pdf",
  exportReturnPdf: "export_return_pdf",
  exportXtx: "export_xtx",
  getAgentConnectionSettings: "get_agent_connection_settings",
  getBillingPlan: "get_billing_plan",
  getBusinessStartInputs: "get_business_start_inputs",
  getCashFlowReport: "get_cash_flow_report",
  getDepreciationSchedule: "get_depreciation",
  getFilingInputs: "get_filing_inputs",
  getFilingReceiptContent: "get_filing_receipt_content",
  getFilingSubmissionHistory: "get_filing_submission_history",
  getFilingSubmissions: "list_filing_submissions",
  getFixedAssetImageContent: "get_fixed_asset_image_content",
  getFreeeTrialBalance: "get_freee_trial_balance",
  getHealth: "health",
  getInvoice: "get_invoice",
  getJevPrompt: "get_classify_settings",
  getRegexRules: "get_classify_settings",
  getReceiptContent: "get_receipt_content",
  getReceiptHistory: "get_receipt_history",
  getSystemOneSettings: "get_systemone_settings",
  getTaxpayerProfile: "get_taxpayer_profile",
  getTransactionHistory: "get_transaction_history",
  importCsv: "import_csv",
  issueInvoice: "issue_invoice",
  linkReceipt: "link_receipt",
  listFilingSnapshots: "list_filing_snapshots",
  listFilingStatuses: "get_filing_status",
  listFixedAssetImages: "list_fixed_asset_images",
  listFixedAssets: "list_fixed_assets",
  listImports: "list_imports",
  listInvoicePayments: "list_invoice_payments",
  listInvoices: "list_invoices",
  listPaymentSuggestions: "suggest_invoice_payments",
  listReceipts: "list_receipts",
  listTransactionHistory: "list_transaction_history",
  listTransactionReceipts: "list_transaction_receipts",
  listTransactions: "list_transactions",
  // REST は署名 URL の発行、ツールは実体のアップロードまで行う別フロー（非等価な対応）
  presignUploadFile: "upload_receipt",
  registerReceipt: "register_receipt",
  recordClassificationFeedback: "classify_feedback",
  replaceYearTransactions: "replace_year_transactions",
  runAgentChat: "agent_chat",
  saveBusinessStartInputs: "save_business_start_inputs",
  saveFilingInputs: "save_filing_inputs",
  saveFilingSubmission: "save_filing_submission",
  saveTaxpayerProfile: "save_taxpayer_profile",
  testAgentSettings: "test_agent_connection",
  testSystemOneSettings: "test_systemone_connection",
  unlinkReceipt: "unlink_receipt",
  updateAgentConnectionSettings: "update_agent_connection_settings",
  updateFilingStatus: "set_filing_status",
  updateFixedAsset: "update_fixed_asset",
  updateInvoice: "update_invoice",
  updateJevPrompt: "update_classify_settings",
  updateRegexRules: "update_classify_settings",
  updateSystemOneSettings: "update_systemone_settings",
  updateTransaction: "update_transaction",
};

/** MCP で提供しない operationId（台帳 G13 の除外リストと一致させること） */
const mcpExcludedOperations = [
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
];

/** 対応する REST operation を持たない MCP ツール（読み取り専用の補助） */
const mcpOnlyTools = [
  "get_transaction",
  "list_account_master",
  "monthly_breakdown",
  "search_tax_knowledge",
];

/** 統合ツール（複数の operation が1ツールに対応する） */
const mergedTools: Record<string, string[]> = {
  get_classify_settings: ["getJevPrompt", "getRegexRules"],
  update_classify_settings: ["updateJevPrompt", "updateRegexRules"],
};

/**
 * 入力項目の別名（REST 側の名前 → ツール側の名前）。
 * パスパラメータの id を対象が分かる名前にしているものと、
 * 統合・改名したものだけを認める。
 */
const inputAliases: Record<string, Record<string, string>> = {
  attachFixedAssetImage: { id: "asset_id" },
  createInvoiceCorrection: { id: "invoice_id" },
  createInvoicePayment: { id: "invoice_id" },
  deleteInvoice: { id: "invoice_id" },
  deleteInvoicePayment: { id: "invoice_id" },
  detachFixedAssetImage: { id: "asset_id" },
  exportInvoicePdf: { id: "invoice_id" },
  getCashFlowReport: { from: "from_month" },
  getInvoice: { id: "invoice_id" },
  issueInvoice: { id: "invoice_id" },
  listFixedAssetImages: { id: "asset_id" },
  listInvoicePayments: { id: "invoice_id" },
  listPaymentSuggestions: { id: "invoice_id" },
  listTransactionReceipts: { id: "transaction_id" },
  updateInvoice: { id: "invoice_id" },
  updateJevPrompt: { prompt: "jev_prompt" },
  updateRegexRules: { rules: "regex_rules" },
};

/**
 * ツール側にだけある入力項目。理由は次の2種:
 *   - 統合ツールの相方 operation の引数
 *   - ツール側の利便引数（presignUploadFile の実体アップロード等）
 */
const toolOnlyArgs: Record<string, string[]> = {
  attachFilingReceipt: ["content_base64"],
  attachFixedAssetImage: ["content_base64", "content_type"],
  calculateAggregate: ["filing_type", "real_estate_business_scale"],
  calculateIncomeTax: ["filing_type", "real_estate_business_scale"],
  presignUploadFile: ["content_base64"],
  // REST はプロフィール自体をボディで受け、ツールは taxpayer に包む
  saveTaxpayerProfile: ["taxpayer"],
  updateJevPrompt: ["regex_rules"],
  updateRegexRules: ["jev_prompt"],
};

/**
 * REST 側にだけある入力項目。計算系は REST が純粋な計算機として
 * 取引配列や総所得を明示で受け、ツールは台帳から読む設計差。
 * 添付系は REST がアップロード済みのファイル ID を受け、ツールは実体を
 * 直接受ける。それ以外はツールが絞った絞り込み条件や固定値（purpose）。
 */
const restOnlyArgs: Record<string, string[]> = {
  attachFilingReceipt: ["file_id"],
  attachFixedAssetImage: ["file_id"],
  // 画面で解析した証憑の同時紐付け（ツールは link_receipt で紐付ける）
  createTransaction: ["receipt_file_ids"],
  // 生バイトで送るときのファイル名ヘッダ（ツールは filename 引数で受ける）
  importCsv: ["x-filename"],
  // REST はプロフィール自体をボディで受け、ツールは taxpayer に包む（toolOnlyArgs 側と対）
  saveTaxpayerProfile: [
    "name",
    "name_kana",
    "zip_code",
    "address",
    "address_line2",
    "birth_date",
    "phone",
    "tax_office_name",
    "tax_office_code",
    "my_number",
    "user_id",
    "occupation",
    "shop_name",
    "jan1_address",
    "invoice_number",
    "previous_zip_code",
    "previous_address",
  ],
  calculateAggregate: ["transactions"],
  calculateAmendment: ["year"],
  calculateConsumption: ["transactions"],
  calculateIncomeTax: ["total_income"],
  calculateTrialBalance: ["transactions", "agriculture"],
  exportReturnPdf: ["transactions", "fixed_assets"],
  exportXtx: ["transactions", "fixed_assets"],
  presignUploadFile: ["purpose"],
};

interface OpenApiOperation {
  operationId?: string;
  parameters?: { name: string; in: string }[];
  requestBody?: {
    content?: Record<string, { schema?: JsonSchema }>;
  };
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

const camelToSnake = (name: string): string => name.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);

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
  for (const key of Object.keys(resolved.properties ?? {})) into.props.add(camelToSnake(key));
  for (const key of resolved.required ?? []) into.required.add(camelToSnake(key));
  for (const sub of resolved.allOf ?? []) collectProps(doc, sub, into);
}

async function loadOperations(): Promise<
  Map<string, { inputs: Set<string>; required: Set<string> }>
> {
  const res = await appFetch(new Request("http://localhost/openapi.json"));
  expect(res.status).toBe(200);
  const doc = (await res.json()) as OpenApiDoc;
  const operations = new Map<string, { inputs: Set<string>; required: Set<string> }>();
  for (const methods of Object.values(doc.paths)) {
    for (const operation of Object.values(methods)) {
      if (!operation.operationId) continue;
      const inputs = new Set<string>();
      const required = new Set<string>();
      for (const parameter of operation.parameters ?? []) {
        const name = camelToSnake(parameter.name);
        inputs.add(name);
        if (parameter.in === "path") required.add(name);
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
  test("全 operationId が対応表か除外リストのどちらかに入る", async () => {
    const operations = await loadOperations();
    const accounted = new Set([...Object.keys(operationToTool), ...mcpExcludedOperations]);
    expect([...operations.keys()].sort()).toEqual([...accounted].sort());
    // 除外リストと対応表が重なっていないこと
    for (const excluded of mcpExcludedOperations) {
      expect(operationToTool[excluded]).toBeUndefined();
    }
  });

  test("全 MCP ツールが対応表か MCP のみリストのどちらかに入る", () => {
    const toolNames = mcpToolDefs.map((tool) => tool.name);
    const accounted = new Set([...Object.values(operationToTool), ...mcpOnlyTools]);
    expect([...toolNames].sort()).toEqual([...accounted].sort());
    // 1つのツールを指す operation が複数あるのは統合ツールだけ
    const counts = new Map<string, number>();
    for (const tool of Object.values(operationToTool)) {
      counts.set(tool, (counts.get(tool) ?? 0) + 1);
    }
    for (const [tool, count] of counts) {
      if (count > 1) expect(mergedTools[tool]).toBeDefined();
    }
    for (const [tool, operations] of Object.entries(mergedTools)) {
      expect(operations.map((op) => operationToTool[op])).toEqual(operations.map(() => tool));
    }
  });

  test("対応ペアの入力項目が別名・例外リストの範囲で一致する", async () => {
    const operations = await loadOperations();
    const toolByName = new Map(mcpToolDefs.map((tool) => [tool.name, tool]));
    for (const [operationId, toolName] of Object.entries(operationToTool)) {
      const rest = operations.get(operationId);
      const tool = toolByName.get(toolName);
      expect(rest, operationId).toBeDefined();
      expect(tool, toolName).toBeDefined();
      if (!rest || !tool) continue;

      const aliases = inputAliases[operationId] ?? {};
      const toolOnly = new Set(toolOnlyArgs[operationId] ?? []);
      const restOnly = new Set(restOnlyArgs[operationId] ?? []);

      const restMapped = new Set<string>();
      for (const input of rest.inputs) {
        if (restOnly.has(input)) continue;
        restMapped.add(aliases[input] ?? input);
      }
      const toolProps = new Set(
        Object.keys(
          (tool.inputSchema as { properties?: Record<string, unknown> }).properties ?? {},
        ).filter((prop) => !toolOnly.has(prop)),
      );
      expect([...restMapped].sort(), operationId).toEqual([...toolProps].sort());

      // REST 側の必須入力は、例外に無い限りツール側にもあること
      for (const requiredInput of rest.required) {
        if (restOnly.has(requiredInput)) continue;
        const mapped = aliases[requiredInput] ?? requiredInput;
        expect(toolProps.has(mapped) || toolOnly.has(mapped), operationId).toBe(true);
      }
    }
  });
});
