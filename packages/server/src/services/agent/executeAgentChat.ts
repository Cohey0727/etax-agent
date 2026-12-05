/**
 * executeAgentChat.ts — 対話エージェント実行の本体（services/agent）。
 *
 * REST（usecases/runAgentChat）と MCP（run_agent_chat ツール）が共用する。
 * 設定の合成（resolveAgentConfig: リクエスト上書き → 保存済み BYOK 設定 →
 * 環境変数）→ キー確認 → 入力検証 → runAgentTurn の順で処理する
 * （入力検証より先に設定・キーのゲートを通し、未設定は 503 を返す）。
 * 失敗は AgentChatError（REST の HTTP ステータス相当つき）で表し、
 * 呼び出し側が表現に合わせて変換する。会話の実行自体は runAgentTurn が担う。
 */
import { normalizeTransactions } from "@etax/shared";
import { APICallError } from "ai";
import { AgentConfig, ConfigError } from "../../lib/config";
import {
  BusinessError,
  databaseErrorKind,
  databaseFailureMessage,
  databaseInputErrorMessage,
  errorMessage,
  formatSafeDbError,
} from "../../lib/errors";
import { UnsafeUrlError } from "../../lib/ssrfGuard";
import { AgentChatRequestSchema, AgentChatResponse } from "../../schemas/agentChat";
import { singleCsvText, validateChatAttachments } from "./agentAttachments";
import { AgentConfigOverrideInput, resolveAgentConfig } from "./resolveAgentConfig";
import { runAgentTurn } from "./runAgentTurn";

/** エージェント実行の失敗。status は REST 側の HTTP ステータスに対応する。 */
export class AgentChatError extends BusinessError {}

const MAX_CHAT_MESSAGES = 100;
const MAX_MESSAGE_CHARS = 50_000;
const MAX_TOTAL_HISTORY_CHARS = 200_000;
const MAX_CSV_TEXT_CHARS = 1_000_000;

/**
 * 対話エージェントを1ターン実行する。raw は REST のリクエストボディと
 * 同じ形（messages / transactions / attachments / csvText / deductions /
 * agentConfig）。検証はここで行う。
 */
export async function executeAgentChat(
  raw: unknown,
  signal?: AbortSignal,
): Promise<AgentChatResponse> {
  const body = (typeof raw === "object" && raw !== null ? raw : null) as Record<
    string,
    unknown
  > | null;
  // 設定画面（外部接続）から送られた接続情報があれば最優先、無ければ
  // サーバー保存済みの BYOK 設定、それも無ければ環境変数を使う。
  const override = body?.["agentConfig"] as AgentConfigOverrideInput | undefined;
  let cfg: AgentConfig;
  try {
    cfg = await resolveAgentConfig(override);
  } catch (e) {
    if (e instanceof UnsafeUrlError) throw new AgentChatError(400, e.message);
    if (e instanceof ConfigError) throw new AgentChatError(500, e.message);
    console.warn(`[agent] 設定の解決に失敗しました: ${errorMessage(e)}`);
    throw new AgentChatError(500, "AI 接続設定の読み込みに失敗しました");
  }
  if (!cfg.apiKey) {
    throw new AgentChatError(
      503,
      "AGENT_API_KEY が未設定のためエージェントは利用できません。サーバーの環境変数に AGENT_API_KEY を設定するか、設定画面の「外部接続」にAPIキーを入力してください（集計・計算・CSV取込はキー不要で使えます）。",
    );
  }
  const parsed = body === null ? null : AgentChatRequestSchema.safeParse(body);
  if (!parsed || !parsed.success) {
    throw new AgentChatError(400, "messages 配列が必要です");
  }
  const data = parsed.data;
  const history = (data.messages as unknown[])
    .filter(
      (m): m is { role: "user" | "assistant"; content: string } =>
        typeof m === "object" &&
        m !== null &&
        ((m as { role?: unknown }).role === "user" ||
          (m as { role?: unknown }).role === "assistant") &&
        typeof (m as { content?: unknown }).content === "string",
    )
    .map((m) => ({ role: m.role, content: m.content }));
  const attachments = data.attachments ?? [];
  if (history.length === 0 && attachments.length === 0) {
    throw new AgentChatError(400, "メッセージまたは添付ファイルが必要です");
  }
  if (history.length > MAX_CHAT_MESSAGES) {
    throw new AgentChatError(400, `メッセージ履歴が多すぎます（上限 ${MAX_CHAT_MESSAGES} 件）`);
  }
  let totalChars = 0;
  for (const m of history) {
    if (m.content.length > MAX_MESSAGE_CHARS) {
      throw new AgentChatError(400, `メッセージが長すぎます（上限 ${MAX_MESSAGE_CHARS} 文字）`);
    }
    totalChars += m.content.length;
  }
  if (totalChars > MAX_TOTAL_HISTORY_CHARS) {
    throw new AgentChatError(
      400,
      `会話履歴の文字数が上限（${MAX_TOTAL_HISTORY_CHARS} 文字）を超えています`,
    );
  }
  const transactions = normalizeTransactions(data.transactions ?? []);
  try {
    validateChatAttachments(attachments);
  } catch (e) {
    throw new AgentChatError(400, errorMessage(e));
  }
  // CSV 添付が1件だけなら、csvText（import_csv_info が読む）にも載せる。
  const csvText = data.csvText ?? singleCsvText(attachments);
  if (csvText !== undefined && csvText.length > MAX_CSV_TEXT_CHARS) {
    throw new AgentChatError(400, `CSV が大きすぎます（上限 ${MAX_CSV_TEXT_CHARS} 文字）`);
  }
  const deductions = data.deductions;
  try {
    return await runAgentTurn(
      cfg,
      history,
      { transactions, csvText, deductions },
      attachments,
      signal,
    );
  } catch (e) {
    if (e instanceof ConfigError) throw new AgentChatError(503, errorMessage(e));
    const dbKind = databaseErrorKind(e);
    if (dbKind === "input") throw new AgentChatError(400, databaseInputErrorMessage);
    if (dbKind === "unavailable") {
      console.warn(`[agent] DB 処理に失敗しました (${formatSafeDbError(e)})`);
      throw new AgentChatError(503, databaseFailureMessage);
    }
    if (APICallError.isInstance(e)) {
      const status = typeof e.statusCode === "number" ? `（HTTP ${e.statusCode}）` : "";
      console.warn(`[agent] LLM 呼び出し失敗${status}: ${e.message}`);
      throw new AgentChatError(502, `AI プロバイダへの接続に失敗しました${status}`);
    }
    if (e instanceof Error && (e.name === "AbortError" || e.name === "TimeoutError")) {
      throw new AgentChatError(502, "AI の応答がタイムアウトまたは中断されました");
    }
    console.warn(`[agent] 実行失敗: ${errorMessage(e)}`);
    throw new AgentChatError(502, "AI エージェントの実行に失敗しました");
  }
}
