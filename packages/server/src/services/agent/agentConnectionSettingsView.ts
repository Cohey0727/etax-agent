/**
 * agentConnectionSettingsView.ts — AI接続設定（BYOK）のレスポンス整形
 * （services/agent）。保存値と有効値を並べ、APIキーは有無だけにする。
 */
import { AgentConfig } from "../../lib/config";
import { StoredAgentSettings } from "../../repositories/agentSettingsRepository";
import { AgentConnectionSettingsResponse } from "../../schemas/agentSettings";

export function toAgentConnectionSettingsResponse(
  stored: StoredAgentSettings,
  effective: AgentConfig,
): AgentConnectionSettingsResponse {
  return {
    baseUrl: stored.baseUrl,
    model: stored.model,
    apiKeySet: stored.apiKey !== "",
    effectiveBaseUrl: stored.baseUrl || effective.baseUrl,
    effectiveModel: stored.model || effective.model,
  };
}
