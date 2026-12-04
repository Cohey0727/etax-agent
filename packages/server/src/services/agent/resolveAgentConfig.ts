/**
 * resolveAgentConfig.ts — 対話エージェント等の実効 AI 接続設定の合成
 * （services/agent）。
 *
 * 優先順位: リクエストの上書き（設定画面の未保存値など）→ サーバーへ保存
 * 済みのユーザー設定（トークン持ち込み / BYOK）→ 環境変数（AGENT_*）。
 * どの段でも、接続先（baseUrl）とキーの出所を揃える（pairApiKeyWithBaseUrl）:
 * カスタム宛先へサーバー環境変数のキーは送らない。カスタム宛先は SSRF
 * 検証（assertSafeUserBaseUrl）を通す。
 */
import { billingEnabled } from "../../gateways/stripeGateway";
import {
  AgentConfig,
  loadAgentConfig,
  pairApiKeyWithBaseUrl,
} from "../../lib/config";
import { getDb } from "../../lib/db";
import { assertSafeUserBaseUrl } from "../../lib/ssrfGuard";
import { authRequired, currentUserId } from "../../lib/tenantContext";
import { readStoredAgentSettings } from "../../repositories/agentSettingsRepository";
import { hasActivePlan } from "../../repositories/subscriptionRepository";

/** リクエスト等から渡される接続情報の上書き（検証前の生値）。 */
export interface AgentConfigOverrideInput {
  apiKey?: unknown;
  baseUrl?: unknown;
  model?: unknown;
}

function stringOrNull(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

/**
 * ベース設定へ接続情報（baseUrl / apiKey / model）を1段重ねる。
 * customBaseUrl があれば SSRF 検証を行い、キーとの対応付けを揃える。
 */
async function applyLayer(
  cfg: AgentConfig,
  layer: { baseUrl: string | null; apiKey: string | null; model: string | null },
): Promise<AgentConfig> {
  if (layer.baseUrl) await assertSafeUserBaseUrl(layer.baseUrl);
  const paired = pairApiKeyWithBaseUrl({
    customBaseUrl: layer.baseUrl,
    serverBaseUrl: cfg.baseUrl,
    userKey: layer.apiKey,
    serverKey: cfg.apiKey,
  });
  return {
    ...cfg,
    baseUrl: paired.baseUrl,
    apiKey: paired.apiKey,
    model: layer.model ?? cfg.model,
  };
}

/**
 * 実効の接続設定を合成する。loadAgentConfig の ConfigError と、
 * カスタム宛先の UnsafeUrlError はそのまま投げる（呼び出し側が表現に
 * 合わせて変換する）。
 */
export async function resolveAgentConfig(
  override?: AgentConfigOverrideInput | null,
): Promise<AgentConfig> {
  let cfg = loadAgentConfig();
  const db = getDb();
  // SaaS 課金有効時、有効な有料プランに加入していないユーザーにはサーバーの
  // AGENT_API_KEY を付与しない（自分の BYOK キーまたはリクエスト指定キーのみ許可）。
  if (authRequired() && billingEnabled()) {
    const paid = db ? await hasActivePlan(db) : false;
    if (!paid) cfg = { ...cfg, apiKey: null };
  }
  // サーバー保存済みのユーザー設定（BYOK）。テナント文脈が無い
  // （認証オフのローカル運用）場合は既定ユーザーとして読む。
  if (db) {
    const stored = await readStoredAgentSettings(db, currentUserId());
    if (stored.baseUrl || stored.model || stored.apiKey) {
      cfg = await applyLayer(cfg, {
        baseUrl: stored.baseUrl || null,
        apiKey: stored.apiKey || null,
        model: stored.model || null,
      });
    }
  }
  if (override) {
    cfg = await applyLayer(cfg, {
      baseUrl: stringOrNull(override.baseUrl),
      apiKey: stringOrNull(override.apiKey),
      model: stringOrNull(override.model),
    });
  }
  return cfg;
}
