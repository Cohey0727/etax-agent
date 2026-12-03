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
import { MCP_TOOLS } from "../src/services/mcp/mcpTools";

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
const OPERATION_TO_TOOL: Record<string, string> = {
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
const MCP_EXCLUDED_OPERATIONS = [
  // 認証の入口系（セッション確立と本人の操作のための入口）
  "authRegister",
  "authLogin",
  "authLogout",
  "authMe",
  "authAnonymous",
  "authConfig",
  "authVerifyEmail",
  "authMagicLinkRequest",
  "authMagicLinkConsume",
  "authTotpSetup",
  "authTotpEnable",
  "authTotpDisable",
  "authLoginTotp",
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
const MCP_ONLY_TOOLS = [
  "get_transaction",
  "list_account_master",
  "monthly_breakdown",
  "search_tax_knowledge",
];

/** 統合ツール（複数の operation が1ツールに対応する） */
const MERGED_TOOLS: Record<string, string[]> = {
  get_classify_settings: ["getJevPrompt", "getRegexRules"],
  update_classify_settings: ["updateJevPrompt", "updateRegexRules"],
};

/**
 * 入力項目の別名（REST 側の名前 → ツール側の名前）。
 * パスパラメータの id を対象が分かる名前にしているものと、
 * 統合・改名したものだけを認める。
 */
const INPUT_ALIASES: Record<string, Record<string, string>> = {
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
 * ツール側にだけある入力項目。理由は次の3種:
 *   - REST ルートが createRoute にボディを宣言しておらず、OpenAPI に
 *     入力スキーマが出ない（ハンドラが Zod で検証する本体の引数）
 *   - 統合ツールの相方 operation の引数
 *   - ツール側の利便引数（presignUploadFile の実体アップロード等）
 */
const TOOL_ONLY_ARGS: Record<string, string[]> = {
  attachFilingReceipt: ["content_base64"],
  attachFixedAssetImage: ["content_base64", "content_type"],
  calculateAggregate: ["filing_type", "real_estate_business_scale"],
  calculateIncomeTax: ["filing_type", "real_estate_business_scale"],
  createFixedAsset: [
    "name",
    "quantity",
    "income_type",
    "acquisition_date",
    "service_start_date",
    "cost",
    "useful_life_years",
    "method",
    "business_ratio_percent",
  ],
  createInvoice: [
    "issue_date",
    "due_date",
    "counterparty_name",
    "counterparty_address",
    "is_qualified",
    "tax_rounding",
    "memo",
    "lines",
  ],
  createInvoicePayment: [
    "transaction_id",
    "amount",
    "fee_amount",
    "discount_amount",
    "treat_excess_as_deposit",
  ],
  createTransaction: [
    "date",
    "description",
    "amount",
    "account",
    "category",
    "income_type",
    "tax_category",
    "fiscal_year",
    "business_ratio_percent",
    "business_ratio_basis",
    "counterparty",
  ],
  importCsv: ["content", "content_base64", "filename", "source_name", "mapping"],
  linkReceipt: ["transaction_id"],
  presignUploadFile: ["content_base64"],
  replaceYearTransactions: ["year", "transactions"],
  runAgentChat: ["messages", "transactions", "csv_text", "attachments", "deductions", "agent_config"],
  saveFilingSubmission: ["acceptance_number", "submitted_date"],
  // REST はプロフィール自体をボディで受け、ツールは taxpayer に包む
  saveTaxpayerProfile: ["taxpayer"],
  updateFilingStatus: ["confirmed", "calculated", "submitted"],
  updateFixedAsset: [
    "name",
    "quantity",
    "income_type",
    "acquisition_date",
    "service_start_date",
    "cost",
    "useful_life_years",
    "method",
    "business_ratio_percent",
    "disposed_date",
  ],
  updateInvoice: [
    "issue_date",
    "due_date",
    "counterparty_name",
    "counterparty_address",
    "is_qualified",
    "tax_rounding",
    "memo",
    "lines",
  ],
  updateJevPrompt: ["regex_rules"],
  updateRegexRules: ["jev_prompt"],
  updateTransaction: [
    "date",
    "fiscal_year",
    "description",
    "amount",
    "account",
    "category",
    "income_type",
    "tax_category",
    "business_ratio_percent",
    "business_ratio_basis",
    "counterparty",
  ],
};

/**
 * REST 側にだけある入力項目。計算系は REST が純粋な計算機として
 * 取引配列や総所得を明示で受け、ツールは台帳から読む設計差。
 * それ以外はツールが絞った絞り込み条件や固定値（purpose）。
 */
const REST_ONLY_ARGS: Record<string, string[]> = {
  calculateAggregate: ["transactions"],
  calculateAmendment: ["year"],
  calculateConsumption: ["transactions"],
  calculateIncomeTax: ["total_income"],
  calculateTrialBalance: ["transactions", "agriculture"],
  exportDomicilePdf: ["year"],
  exportReturnPdf: ["transactions", "fixed_assets", "balance_sheet"],
  exportXtx: ["transactions", "fixed_assets", "balance_sheet"],
  listInvoices: ["from", "to", "min_total", "max_total"],
  listTransactions: ["income_type"],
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

const camelToSnake = (name: string): string =>
  name.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);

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
    const accounted = new Set([...Object.keys(OPERATION_TO_TOOL), ...MCP_EXCLUDED_OPERATIONS]);
    expect([...operations.keys()].sort()).toEqual([...accounted].sort());
    // 除外リストと対応表が重なっていないこと
    for (const excluded of MCP_EXCLUDED_OPERATIONS) {
      expect(OPERATION_TO_TOOL[excluded]).toBeUndefined();
    }
  });

  test("全 MCP ツールが対応表か MCP のみリストのどちらかに入る", () => {
    const toolNames = MCP_TOOLS.map((tool) => tool.name);
    const accounted = new Set([...Object.values(OPERATION_TO_TOOL), ...MCP_ONLY_TOOLS]);
    expect([...toolNames].sort()).toEqual([...accounted].sort());
    // 1つのツールを指す operation が複数あるのは統合ツールだけ
    const counts = new Map<string, number>();
    for (const tool of Object.values(OPERATION_TO_TOOL)) {
      counts.set(tool, (counts.get(tool) ?? 0) + 1);
    }
    for (const [tool, count] of counts) {
      if (count > 1) expect(MERGED_TOOLS[tool]).toBeDefined();
    }
    for (const [tool, operations] of Object.entries(MERGED_TOOLS)) {
      expect(operations.map((op) => OPERATION_TO_TOOL[op])).toEqual(operations.map(() => tool));
    }
  });

  test("対応ペアの入力項目が別名・例外リストの範囲で一致する", async () => {
    const operations = await loadOperations();
    const toolByName = new Map(MCP_TOOLS.map((tool) => [tool.name, tool]));
    for (const [operationId, toolName] of Object.entries(OPERATION_TO_TOOL)) {
      const rest = operations.get(operationId);
      const tool = toolByName.get(toolName);
      expect(rest, operationId).toBeDefined();
      expect(tool, toolName).toBeDefined();
      if (!rest || !tool) continue;

      const aliases = INPUT_ALIASES[operationId] ?? {};
      const toolOnly = new Set(TOOL_ONLY_ARGS[operationId] ?? []);
      const restOnly = new Set(REST_ONLY_ARGS[operationId] ?? []);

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
