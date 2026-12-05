/**
 * types.ts — アプリで使う API の型。中身はすべて OpenAPI から生成した
 * @etax/api-client の型で、ここでは画面での呼び名を付けるだけ（手書きしない）。
 */
import {
  AccountClassification,
  ApiKeyResponse,
  CreateFixedAssetRequest,
  CreateInvoiceRequest,
  CreateTransactionRequest,
  AuthConfigResponse,
  AuthSessionResponse,
  EmailVerificationPendingResponse,
  GetCashFlowReportData,
  InvoiceLineInput,
  ListInvoicesData,
  TotpChallengeResponse,
  TransactionHistoryEntry,
} from "@etax/api-client";

export type {
  AccessCapabilities,
  AccountClassification,
  AgentChatAttachment as ChatAttachmentUpload,
  AgentChatResponse,
  AgentConnectionSettingsResponse as AgentConnectionSettings,
  AnalyzeReceiptResponse,
  AuthConfigResponse as AuthConfig,
  AuthUser,
  BillingPlanResponse as BillingPlan,
  BookkeepingMethod,
  BusinessStartIncomeType,
  BusinessStartInputs,
  BusinessStartInputsResponse,
  CalculateTrialBalanceRequest as FetchTrialBalanceRequest,
  CashFlowMonth,
  CashFlowReceipt,
  CashFlowReportResponse as CashFlowReport,
  CashFlowScheduledReceipt,
  CreateInvoicePaymentRequest as CreateInvoicePaymentInput,
  CsvMapping,
  DepreciationScheduleResponse as DepreciationSummary,
  ExportBusinessStartPdfRequest,
  ExportBusinessStartPdfResponse,
  ExportConsumptionXtxRequest,
  ExportConsumptionXtxResponse,
  ExportDomicilePdfRequest,
  ExportDomicilePdfResponse,
  ExportReturnPdfResponse,
  ExportXtxRequest,
  ExportXtxResponse,
  FilingSnapshot,
  FilingSnapshotFigures,
  FilingStatus,
  FilingSubmission,
  FilingSubmissionHistoryEntry,
  FilingSubmissionKind,
  FixedAsset as FixedAssetRecord,
  FixedAssetImage as FixedAssetImageRecord,
  FreeeTrialBalanceResponse as FreeeTrialBalance,
  ImportCsvResponse,
  Invoice as InvoiceRecord,
  InvoiceLineInput,
  InvoicePaymentsResponse as InvoicePaymentsResult,
  JevPromptResponse as JevPromptInfo,
  McpInfoResponse as McpInfo,
  PresignUploadFileResponse,
  Receipt as ReceiptRecord,
  ReceiptHistoryEntry,
  ReceiptListResponse,
  ReconciliationCandidate as ReconciliationCandidateRecord,
  RegexRule as RegexRuleItem,
  RegexRulesResponse as RegexRulesInfo,
  SalarySituationRow,
  SystemOneSettingsResponse as SystemOneSettings,
  TaxpayerProfile as XtxTaxpayerInput,
  TaxpayerProfileResult,
  TestAgentSettingsResponse as AgentTestResult,
  TestSystemOneSettingsResponse as SystemOneTestResult,
  Transaction as LedgerTransaction,
  Transaction as LedgerTransactionSnapshot,
  TransactionHistoryEntry,
  TransactionList as ListLedgerTransactionsResponse,
  TrialBalanceBs,
  TrialBalanceBsRow,
  TrialBalanceMonth,
  TrialBalanceOther,
  TrialBalancePl,
  TrialBalanceResponse,
} from "@etax/api-client";

/** API キー（一覧の1件・発行の結果）。発行の結果だけ平文の key を持つ。 */
export type ApiKeyItem = NonNullable<ApiKeyResponse>;
export type CreatedApiKey = ApiKeyItem & { key: string };
export type ApiKeyStatus = ApiKeyItem["status"];
export type ApiKeyScope = NonNullable<ApiKeyItem["scope"]>;

/** 科目判定の根拠。 */
export type ClassificationSource = AccountClassification["source"];

/** 利用可能なログイン方法。 */
export type AuthMethods = AuthConfigResponse["methods"];

/** ログイン・登録・リンク消費の応答（セッション発行・TOTP チャレンジ・メール確認待ち）。 */
export type LoginResponse =
  AuthSessionResponse | TotpChallengeResponse | EmailVerificationPendingResponse;

/** 資金繰りレポートの条件。 */
export type FetchCashFlowRequest = NonNullable<GetCashFlowReportData["query"]>;

/** 請求書の検索条件。 */
export type InvoiceSearchFilters = NonNullable<ListInvoicesData["query"]>;

/** 変更履歴の操作。 */
export type HistoryAction = TransactionHistoryEntry["action"];

/**
 * 画面のフォームが送る入力。サーバーは省略時の既定値を持つが、画面は
 * すべての項目を埋めて送る（証憑の紐付けだけは任意）。
 */
export type LedgerTransactionInput = Required<Omit<CreateTransactionRequest, "receipt_file_ids">> &
  Pick<CreateTransactionRequest, "receipt_file_ids">;
export type InvoiceInput = Required<Omit<CreateInvoiceRequest, "lines">> & {
  lines: Required<InvoiceLineInput>[];
};
export type FixedAssetInput = Required<CreateFixedAssetRequest>;

export { ChatRole } from "@etax/shared";
export type { ChatAttachmentRef, ChatMessage, ChatToolCall } from "@etax/shared";

/**
 * 設定画面「外部接続」から入れる AI 接続の上書き。空文字の項目はサーバー側の設定を使う。
 * チャット送信時に、入っている項目だけを agentConfig として送る。
 */
export interface AgentConnectionConfig {
  baseUrl: string;
  model: string;
  apiKey: string;
}

/** 資格情報として渡すテキスト（パスワードやAPIキー）の型。 */
export type CredentialText = string;
