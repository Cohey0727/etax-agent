/**
 * settings.ts — 設定画面（API キー・MCP・外部接続・判定ルール）のAPI。
 */
import * as sdk from "@etax/api-client";
import { ApiError, dataOf, longRequest } from "./client";
import {
  AgentTestResult,
  ApiKeyItem,
  CreatedApiKey,
  JevPromptInfo,
  McpInfo,
  RegexRuleItem,
  RegexRulesInfo,
  SystemOneSettings,
  SystemOneTestResult,
} from "./types";

/** 接続テストの入力（フォームの未保存の値）。 */
interface ConnectionTestInput {
  baseUrl?: string;
  model?: string;
  apiKey?: string;
}

/** 外部エージェント連携（MCP）用 API キーの一覧を取得する。 */
export async function fetchApiKeys(): Promise<ApiKeyItem[]> {
  const keys = await dataOf(sdk.authListApiKeys());
  return keys.filter((key) => key !== null);
}

/** API キーを発行する。平文キーはこの応答でしか返らない。 */
export async function createApiKey(
  name: string,
  expiresAt: string | null,
): Promise<CreatedApiKey> {
  const created = await dataOf(sdk.authCreateApiKey({ body: { name, expires_at: expiresAt } }));
  if (!created?.key) throw new ApiError(500, "API キーの発行に失敗しました");
  return { ...created, key: created.key };
}

/** API キーを失効させる。 */
export async function revokeApiKey(id: number): Promise<void> {
  await dataOf(sdk.authRevokeApiKey({ path: { id } }));
}

/** MCP の接続情報（エンドポイントと公開ツール一覧）を取得する。 */
export async function fetchMcpInfo(): Promise<McpInfo> {
  return dataOf(sdk.getMcpInfo());
}

/** SystemOne（jev）接続設定を取得する。 */
export async function fetchSystemOneSettings(): Promise<SystemOneSettings> {
  return dataOf(sdk.getSystemOneSettings());
}

/** SystemOne（jev）接続設定を保存する。apiKey は渡した時だけ差し替わる。 */
export async function updateSystemOneSettings(input: {
  baseUrl: string;
  model: string;
  apiKey?: string;
  clearApiKey?: boolean;
}): Promise<SystemOneSettings> {
  return dataOf(sdk.updateSystemOneSettings({ body: input }));
}

/** SystemOne（jev）への接続テスト。 */
export async function testSystemOneSettings(
  input: ConnectionTestInput,
): Promise<SystemOneTestResult> {
  return dataOf(sdk.testSystemOneSettings({ ...longRequest, body: input }));
}

/** 外部接続（AI）への接続テスト。 */
export async function testAgentSettings(input: ConnectionTestInput): Promise<AgentTestResult> {
  return dataOf(sdk.testAgentSettings({ ...longRequest, body: input }));
}

/** 正規表現ルール一式（カスタム／自動生成／実効）を取得する。 */
export async function fetchRegexRules(): Promise<RegexRulesInfo> {
  return dataOf(sdk.getRegexRules());
}

/** 正規表現ルールを保存する（空配列でカスタムを消して自動生成に戻る）。 */
export async function updateRegexRules(rules: RegexRuleItem[]): Promise<RegexRulesInfo> {
  return dataOf(sdk.updateRegexRules({ body: { rules } }));
}

/** jev用プロンプト一式（カスタム／自動生成／実効）を取得する。 */
export async function fetchJevPrompt(): Promise<JevPromptInfo> {
  return dataOf(sdk.getJevPrompt());
}

/** jev用プロンプトを保存する（空文字でカスタムを消して自動生成に戻る）。 */
export async function updateJevPrompt(prompt: string): Promise<JevPromptInfo> {
  return dataOf(sdk.updateJevPrompt({ body: { prompt } }));
}
