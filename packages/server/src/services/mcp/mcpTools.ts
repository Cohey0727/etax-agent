/**
 * mcpTools.ts — MCP（外部エージェント連携）で公開するツールの一覧と実行（services/mcp）。
 *
 * ツールは 2 種類:
 *   - OpenAPI から自動生成したツール（openApiTools）。除外リスト以外の全
 *     オペレーションが対象で、実行は REST ルートへの内部リクエスト。
 *   - OpenAPI に対応するオペレーションが無い MCP 専用ツール（手書き）。
 *     帳簿DBの取引を読む集計・税額計算・申告書類の出力と、読み取りの補助、
 *     ファイルのアップロード。名前は mcpOnlyToolNames に固定し、契約テストが
 *     生成ツールとの重複や漏れを検出する。
 *
 * アプリ内エージェント（services/agent）との違い: こちらはサーバー自身の
 * 帳簿DBを正として読み書きする。数字の計算はすべて @etax/shared の決定的な
 * 関数が行い（LLM に計算させない）、e-Tax への最終提出は行わない（納税者本人の操作）。
 */
import { DrizzleQueryError } from "drizzle-orm/errors";
import { billingEnabled } from "../../gateways/stripeGateway";
import { errorMessage, formatSafeDbError } from "../../lib/errors";
import { authRequired } from "../../lib/tenantContext";
import { hasActivePlan } from "../../repositories/subscriptionRepository";
import { mcpCalcTools } from "./mcpCalcTools";
import { mcpLedgerExportTools } from "./mcpLedgerExportTools";
import { mcpSupportTools } from "./mcpSupportTools";
import { McpToolDef, McpToolHandler, McpToolModule, McpToolResult, requireDb } from "./mcpToolKit";
import { callGeneratedTool, generatedToolDefs } from "./openApiTools";

/** MCP 専用ツール（手書き）のモジュール。 */
const mcpOnlyModules: McpToolModule[] = [mcpCalcTools, mcpLedgerExportTools, mcpSupportTools];

const mcpOnlyHandlers: Record<string, McpToolHandler> = Object.assign(
  {},
  ...mcpOnlyModules.map((module) => module.handlers),
);

/** MCP 専用ツールの定義一覧。 */
export const mcpOnlyToolDefs: McpToolDef[] = mcpOnlyModules.flatMap((module) => module.tools);

/** 公開ツール一覧（OpenAPI から生成したツール＋MCP 専用ツール）。 */
export function listMcpTools(): McpToolDef[] {
  return [...generatedToolDefs(), ...mcpOnlyToolDefs];
}

/** REST の planGate（/api/etax/*）と対応する、課金対象の MCP 専用ツール。 */
const planGatedOnlyTools: ReadonlySet<string> = new Set([
  "export_ledger_xtx",
  "export_ledger_return_pdf",
]);

/**
 * プランゲート（REST 側 planGateMiddleware と同じ条件）。
 * SaaS モード（認証必須＋課金有効）のときだけ、/api/etax/* に対応する
 * 出力系の MCP 専用ツールは有効なプランを必須にする。生成ツールは REST の
 * ゲートがそのまま効く。
 */
async function assertPlanForGatedTool(name: string): Promise<void> {
  if (!planGatedOnlyTools.has(name)) return;
  if (!authRequired() || !billingEnabled()) return;
  const db = requireDb();
  if (await hasActivePlan(db)) return;
  throw new Error("この機能は有料プラン（月額490円）への加入が必要です");
}

/** MCP ツールの実行。例外は isError の結果として返す（呼び出し側で判断できるように）。 */
export async function dispatchMcpTool(
  name: string,
  args: Record<string, unknown>,
): Promise<McpToolResult> {
  try {
    const handler = mcpOnlyHandlers[name];
    if (handler) {
      await assertPlanForGatedTool(name);
      return await handler(args);
    }
    const generated = await callGeneratedTool(name, args);
    if (generated) return generated;
    return {
      content: [{ type: "text", text: `未知のツールです: ${name}` }],
      isError: true,
    };
  } catch (e) {
    return { content: [{ type: "text", text: toolErrorText(e) }], isError: true };
  }
}

/**
 * ツールの例外をクライアントへ返す文言にする。DB の例外は SQL 文とパラメータを
 * 含むため、クライアントへは返さずサーバーログにだけ残す。
 */
function toolErrorText(e: unknown): string {
  if (e instanceof DrizzleQueryError) {
    console.warn(`[mcp] DB の操作に失敗しました (${formatSafeDbError(e)})`);
    return "Error: データベースの操作に失敗しました（入力値が範囲外か、データベースに接続できません）";
  }
  return `${e instanceof Error ? e.name : "Error"}: ${errorMessage(e)}`;
}
