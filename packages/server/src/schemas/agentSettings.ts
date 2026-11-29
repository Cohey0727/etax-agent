/**
 * agentSettings.ts — 外部接続（AI）接続テストAPIのスキーマ（schemas）。
 * テストは設定画面の未保存の値でも試せるよう、項目はすべて任意。
 * 省略した項目はサーバーの現在の設定（環境変数）で補う。
 */
import { z } from "@hono/zod-openapi";

const keyField = z.string().max(500).optional();

export const TestAgentSettingsRequestSchema = z
  .object({
    baseUrl: z.string().max(500).optional(),
    model: z.string().max(200).optional(),
    apiKey: keyField,
  })
  .openapi("TestAgentSettingsRequest");

export const TestAgentSettingsResponseSchema = z
  .object({
    ok: z.boolean(),
    /** テストに使ったモデル名。 */
    model: z.string().nullable(),
    /** モデルからの応答（先頭だけ）。 */
    reply: z.string().nullable(),
    /** 失敗した場合の理由。 */
    error: z.string().nullable(),
  })
  .openapi("TestAgentSettingsResponse");

export type TestAgentSettingsResponse = z.infer<typeof TestAgentSettingsResponseSchema>;

/**
 * トークン持ち込み（BYOK）: ユーザーがサーバーへ保存した AI 接続設定。
 * APIキーの実値はレスポンスに含めない（設定済みかどうかだけを返す）。
 */
export const AgentConnectionSettingsResponseSchema = z
  .object({
    /** サーバーへ保存された値（未保存なら空文字）。 */
    baseUrl: z.string(),
    model: z.string(),
    /** APIキーが保存済みかどうか（実値は返さない）。 */
    apiKeySet: z.boolean(),
    /** いま実際に使われる値（保存値 → 環境変数 → デフォルト）。 */
    effectiveBaseUrl: z.string(),
    effectiveModel: z.string(),
  })
  .openapi("AgentConnectionSettingsResponse");

export type AgentConnectionSettingsResponse = z.infer<
  typeof AgentConnectionSettingsResponseSchema
>;

export const UpdateAgentConnectionSettingsRequestSchema = z
  .object({
    /** 空文字なら保存値を消す（サーバー設定を使う）。 */
    baseUrl: z.string().max(500),
    model: z.string().max(200),
    /** 省略または空文字なら既存のキーを維持する。 */
    apiKey: keyField,
    /** true なら保存済みAPIキーを削除する。 */
    clearApiKey: z.boolean().optional(),
  })
  .openapi("UpdateAgentConnectionSettingsRequest");

export type UpdateAgentConnectionSettingsRequest = z.infer<
  typeof UpdateAgentConnectionSettingsRequestSchema
>;
