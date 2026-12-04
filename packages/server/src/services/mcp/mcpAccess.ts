/**
 * mcpAccess.ts — MCP ツールの読み取り／書き込み分類（services/mcp）。
 *
 * MCP の権限境界（docs/architecture.md）: 接続のスコープは API キーが
 * 持ち、読み取り専用（read）のキーでは書き込みツールを実行できない。
 * 範囲未指定（none）のキーでは一切の操作を許可しない。
 *
 * 分類はこのファイルに全ツール分を明示する。新しいツールを足したら
 * ここにも分類を足すこと（契約テストが未分類を検出する）。
 * 未分類のツール名は安全側に倒して書き込み扱いにする。
 */
import { McpScope } from "../../lib/tenantContext";

export type McpToolAccess = "read" | "write";

/** 書き込みツール（帳簿・設定・ファイル等の状態を変えるもの）。 */
export const MCP_WRITE_TOOLS: ReadonlySet<string> = new Set([
  "add_transaction",
  "agent_chat",
  "analyze_receipt",
  "attach_filing_receipt",
  "attach_fixed_asset_image",
  "classify_feedback",
  "create_filing_snapshot",
  "create_invoice",
  "create_invoice_correction",
  "create_invoice_payment",
  "delete_filing_submission",
  "delete_fixed_asset",
  "delete_invoice",
  "delete_invoice_payment",
  "delete_transaction",
  "detach_fixed_asset_image",
  "import_csv",
  "issue_invoice",
  "link_receipt",
  "register_fixed_asset",
  "register_receipt",
  "replace_year_transactions",
  "save_business_start_inputs",
  "save_filing_inputs",
  "save_filing_submission",
  "save_taxpayer_profile",
  "set_filing_status",
  "unlink_receipt",
  "update_agent_connection_settings",
  "update_classify_settings",
  "update_fixed_asset",
  "update_invoice",
  "update_systemone_settings",
  "update_transaction",
  "upload_receipt",
]);

/** 読み取りツール（計算・取得・生成のみで状態を変えないもの）。 */
export const MCP_READ_TOOLS: ReadonlySet<string> = new Set([
  "aggregate_year",
  "amendment_delta",
  "classify_account",
  "classify_batch",
  "consumption_tax",
  "export_blue_return_pdf",
  "export_consumption_xtx",
  "export_domicile_change_pdf",
  "export_ledger_pdf",
  "export_opening_notice_pdf",
  "export_return_pdf",
  "export_xtx",
  "get_agent_connection_settings",
  "get_billing_plan",
  "get_business_start_inputs",
  "get_cash_flow_report",
  "get_classify_settings",
  "get_depreciation",
  "get_filing_inputs",
  "get_filing_receipt_content",
  "get_filing_status",
  "get_filing_submission_history",
  "get_fixed_asset_image_content",
  "get_freee_trial_balance",
  "get_invoice",
  "get_invoice_pdf",
  "get_receipt_content",
  "get_receipt_history",
  "get_systemone_settings",
  "get_taxpayer_profile",
  "get_transaction",
  "get_transaction_history",
  "get_trial_balance",
  "health",
  "income_tax",
  "list_account_master",
  "list_filing_snapshots",
  "list_filing_submissions",
  "list_fixed_asset_images",
  "list_fixed_assets",
  "list_imports",
  "list_invoice_payments",
  "list_invoices",
  "list_receipts",
  "list_transaction_history",
  "list_transaction_receipts",
  "list_transactions",
  "monthly_breakdown",
  "search_tax_knowledge",
  "suggest_invoice_payments",
  "test_agent_connection",
  "test_systemone_connection",
]);

/** ツールの分類。未分類は安全側（書き込み扱い）。 */
export function mcpToolAccess(name: string): McpToolAccess {
  if (MCP_READ_TOOLS.has(name)) return "read";
  return "write";
}

/**
 * スコープがそのツールの実行を許可するか。
 * scope が undefined（文脈なし＝認証オフのローカル運用・直接実行）は制限なし。
 */
export function mcpScopeAllows(scope: McpScope | undefined, toolName: string): boolean {
  if (scope === undefined || scope === "write") return true;
  if (scope === "none") return false;
  return mcpToolAccess(toolName) === "read";
}

/** スコープで拒否するときの説明文。 */
export function mcpScopeDenialMessage(scope: McpScope | undefined, toolName: string): string {
  if (scope === "none") {
    return (
      "この API キーには操作範囲（スコープ）が指定されていないため、MCP の操作は許可されていません。" +
      "設定画面でスコープを指定した API キーを発行し直してください。"
    );
  }
  return (
    `ツール ${toolName} は書き込み操作のため、読み取り専用（read）の API キーでは実行できません。` +
    "書き込みには write スコープの API キーを使ってください。"
  );
}
