/**
 * mcpAccess.ts — MCP ツールの読み取り／書き込み分類（services/mcp）。
 *
 * MCP の権限境界（docs/architecture.md）: 接続のスコープは API キーが
 * 持ち、読み取り専用（read）のキーでは書き込みツールを実行できない。
 * 範囲未指定（none）のキーでは一切の操作を許可しない。
 *
 * OpenAPI から生成したツールは、REST の API キー判定（apiKeyRestDenialReason）と
 * 同じ規則で、呼び出す REST のメソッドとパスから分類する（REST と MCP で
 * 判定がずれない）。手書きの MCP 専用ツールだけ、ここに読み取りの一覧を持つ。
 * 未分類のツール名は安全側に倒して書き込み扱いにする。
 */
import { McpScope } from "../../lib/tenantContext";
import { apiKeyRestDenialReason } from "../auth/authSession";
import { generatedToolRoute } from "./openApiTools";

export type McpToolAccess = "read" | "write";

/** 読み取りの MCP 専用ツール（帳簿の読み取り・計算・生成のみで状態を変えないもの）。 */
export const mcpOnlyReadTools: ReadonlySet<string> = new Set([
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
]);

/** ツールの分類。未分類は安全側（書き込み扱い）。 */
export function mcpToolAccess(name: string): McpToolAccess {
  if (mcpOnlyReadTools.has(name)) return "read";
  const route = generatedToolRoute(name);
  if (route && apiKeyRestDenialReason("read", route.method, route.path) === null) return "read";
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
