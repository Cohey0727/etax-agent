/**
 * settings.ts — 設定画面（外部接続・API キー・MCP・判定ルール）の API 呼び出し。
 */
import * as sdk from "@etax/api-client";
import {
  AgentConnectionSettings,
  AgentTestResult,
  ApiKeyItem,
  ApiKeyScope,
  CreatedApiKey,
  JevPromptInfo,
  McpInfo,
  RegexRuleItem,
  RegexRulesInfo,
  SystemOneSettings,
  SystemOneTestResult,
} from "@types";
import { dataOf } from "./apiResult";

/** 接続設定の保存内容。apiKey は渡した時だけ差し替わる。 */
interface ConnectionSettingsInput {
  baseUrl: string;
  model: string;
  apiKey?: string;
  clearApiKey?: boolean;
}

/** 接続テストの入力（フォームの未保存の値）。 */
interface ConnectionTestInput {
  baseUrl?: string;
  model?: string;
  apiKey?: string;
}

/** SystemOne（jev）接続設定を取得する。 */
export async function fetchSystemOneSettings(): Promise<SystemOneSettings> {
  return dataOf(sdk.getSystemOneSettings());
}

/** SystemOne（jev）接続設定を保存する。 */
export async function updateSystemOneSettings(
  input: ConnectionSettingsInput,
): Promise<SystemOneSettings> {
  return dataOf(sdk.updateSystemOneSettings({ body: input }));
}

/** SystemOne（jev）への接続テスト。 */
export async function testSystemOneSettings(
  input: ConnectionTestInput,
): Promise<SystemOneTestResult> {
  return dataOf(sdk.testSystemOneSettings({ body: input }));
}

/** AI接続設定（トークン持ち込み / BYOK、サーバー保存分）を取得する。キーは有無のみ。 */
export async function fetchAgentConnectionSettings(): Promise<AgentConnectionSettings> {
  return dataOf(sdk.getAgentConnectionSettings());
}

/** AI接続設定（BYOK）をサーバーへ保存する。 */
export async function updateAgentConnectionSettings(
  input: ConnectionSettingsInput,
): Promise<AgentConnectionSettings> {
  return dataOf(sdk.updateAgentConnectionSettings({ body: input }));
}

/** 外部接続（AI）への接続テスト。 */
export async function testAgentSettings(input: ConnectionTestInput): Promise<AgentTestResult> {
  return dataOf(sdk.testAgentSettings({ body: input }));
}

/** 外部エージェント連携（MCP）用 API キーの一覧を取得する。 */
export async function fetchApiKeys(): Promise<ApiKeyItem[]> {
  const keys = await dataOf(sdk.authListApiKeys());
  return keys.filter((key) => key !== null);
}

/** 平文キーつきの API キー。平文が無ければ null。 */
function withPlainKey(key: ApiKeyItem | null): CreatedApiKey | null {
  return key?.key ? { ...key, key: key.key } : null;
}

/** API キーを発行する。平文キーはこの応答でしか返らない。expiresAt が null なら無期限。 */
export async function createApiKey(
  name: string,
  expiresAt: string | null,
  scope?: ApiKeyScope,
): Promise<CreatedApiKey> {
  const created = withPlainKey(
    await dataOf(
      sdk.authCreateApiKey({ body: { name, expires_at: expiresAt, ...(scope ? { scope } : {}) } }),
    ),
  );
  if (!created) throw new Error("API キーの発行に失敗しました");
  return created;
}

/** API キーを失効させる（サーバー側では行が残り、認証だけが即座に拒否される）。 */
export async function revokeApiKey(id: number): Promise<void> {
  await dataOf(sdk.authRevokeApiKey({ path: { id } }));
}

/**
 * 初回 API キーの提示を受ける（サインアップ応答に平文を載せられなかった
 * 経路の初回到達用）。提示できる場合だけ平文つきのキーが返り、それ以外は null。
 */
export async function claimInitialApiKey(): Promise<CreatedApiKey | null> {
  const data = await dataOf(sdk.authClaimInitialApiKey());
  return withPlainKey(data.api_key);
}

/**
 * 初回 API キーの提示を終える（セットアップ画面を閉じたときに呼ぶ）。
 * サーバー側に提示済みが記録され、平文の保持が消える。以後は claim
 * してもキーは返らない。
 */
export async function dismissInitialApiKey(): Promise<void> {
  await dataOf(sdk.authDismissInitialApiKey());
}

/** MCP の接続情報（エンドポイントと公開ツール一覧）を取得する。 */
export async function fetchMcpInfo(): Promise<McpInfo> {
  return dataOf(sdk.getMcpInfo());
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
