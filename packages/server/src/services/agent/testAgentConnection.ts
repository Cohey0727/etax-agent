/**
 * testAgentConnection.ts — 外部接続（AI）の接続テストの本体（services/agent）。
 *
 * REST（usecases/testAgentSettings）と MCP（test_agent_connection ツール）が
 * 共用する。設定画面の未保存の値でもテストできるよう、渡された項目だけ
 * サーバーの現在の設定に上書きして、最小の生成リクエストを1回投げる。
 * 上書きの規則は executeAgentChat の agentConfig 上書きと同じ。
 */
import { APICallError, generateText } from "ai";
import { createAgentModel } from "../../gateways/agentModelGateway";
import { AgentConfig, ConfigError } from "../../lib/config";
import { UnsafeUrlError } from "../../lib/ssrfGuard";
import { TestAgentSettingsResponse } from "../../schemas/agentSettings";
import { resolveAgentConfig } from "./resolveAgentConfig";

/** 接続確認で AI の応答を待つ上限時間。 */
const AGENT_CONNECTION_TEST_TIMEOUT_MS = 30_000;

/** 接続テストへの上書き入力（省略した項目はサーバーの現在の設定を使う）。 */
export interface TestAgentConnectionInput {
  baseUrl?: string;
  model?: string;
  apiKey?: string;
}

function safeConnectionError(e: unknown): string {
  if (e instanceof UnsafeUrlError || e instanceof ConfigError) return e.message;
  if (APICallError.isInstance(e)) {
    const status = typeof e.statusCode === "number" ? `（HTTP ${e.statusCode}）` : "";
    console.warn(`[agent] 接続テスト失敗${status}: ${e.message}`);
    return `AI プロバイダへの接続に失敗しました${status}`;
  }
  console.warn(`[agent] 接続テスト失敗: ${e instanceof Error ? e.message : String(e)}`);
  return "AI プロバイダへの接続に失敗しました（URL・モデル名・APIキーを確認してください）";
}

/** 外部接続（AI）への接続テスト。失敗しても例外にせず ok=false で返す。 */
export async function testAgentConnection(
  input: TestAgentConnectionInput,
): Promise<TestAgentSettingsResponse> {
  let cfg: AgentConfig;
  try {
    // 合成規則は実行時と同じ（未保存の上書き → 保存済み BYOK 設定 → 環境変数）。
    // カスタム宛先の SSRF 検証とキー対応付けも resolveAgentConfig が担う。
    cfg = await resolveAgentConfig({
      baseUrl: input.baseUrl,
      model: input.model,
      apiKey: input.apiKey,
    });
  } catch (e) {
    return { ok: false, model: null, reply: null, error: safeConnectionError(e) };
  }
  if (!cfg.apiKey) {
    return {
      ok: false,
      model: cfg.model,
      reply: null,
      error: "APIキーが未設定です（サーバーの環境変数か、この画面で入力してください）",
    };
  }
  try {
    const result = await generateText({
      model: createAgentModel(cfg),
      prompt: "接続テストです。「OK」とだけ返してください。",
      maxOutputTokens: 16,
      abortSignal: AbortSignal.timeout(AGENT_CONNECTION_TEST_TIMEOUT_MS),
    });
    return {
      ok: true,
      model: cfg.model,
      reply: result.text.trim().slice(0, 100) || null,
      error: null,
    };
  } catch (e) {
    return { ok: false, model: cfg.model, reply: null, error: safeConnectionError(e) };
  }
}
