/**
 * agentConnection.ts — エージェント接続設定（baseUrl / model / apiKey）の
 * 保持（utils）。アカウントごとに分けて保持する。
 *
 * 保持はメモリ内に限り、再読み込みで消える。APIキーを平文のまま
 * ブラウザの保存領域には置かない。
 */
import { AgentConnectionConfig } from "@types";
import { readMemoryItem, userScopedKey, writeMemoryItem } from "./userStorage";

const CONNECTION_STORAGE_KEY = "etax-agent-connection";

/** 保持中の接続設定を読む。 */
export const loadAgentConnection = (): AgentConnectionConfig => {
  const raw = readMemoryItem(userScopedKey(CONNECTION_STORAGE_KEY));
  if (!raw) return { baseUrl: "", model: "", apiKey: "" };
  try {
    const parsed = JSON.parse(raw) as Partial<AgentConnectionConfig>;
    return {
      baseUrl: typeof parsed.baseUrl === "string" ? parsed.baseUrl : "",
      model: typeof parsed.model === "string" ? parsed.model : "",
      apiKey: typeof parsed.apiKey === "string" ? parsed.apiKey : "",
    };
  } catch {
    // 読めない値では未設定として扱う
    return { baseUrl: "", model: "", apiKey: "" };
  }
};

/** 接続設定をメモリ内に保持する。 */
export const saveAgentConnection = (config: AgentConnectionConfig): void => {
  writeMemoryItem(userScopedKey(CONNECTION_STORAGE_KEY), JSON.stringify(config));
};

/** 保持中の APIキーを消す（ログアウト時）。baseUrl と model は残す。 */
export const clearStoredAgentApiKey = (): void => {
  const current = loadAgentConnection();
  if (current.apiKey) saveAgentConnection({ ...current, apiKey: "" });
};
