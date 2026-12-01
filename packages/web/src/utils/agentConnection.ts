/**
 * agentConnection.ts — エージェント接続設定（baseUrl / model / apiKey）の
 * 保持（utils）。アカウントごとに分けて保持する。
 *
 * baseUrl と model はメモリ内にだけ持ち（再読み込みで消える）、APIキーは
 * 平文のまま永続保存しないため sessionStorage（タブを閉じると消える）に
 * 保持する。
 */
import { AgentConnectionConfig } from "@types";
import { readMemoryItem, userScopedKey, writeMemoryItem } from "./userStorage";

const CONNECTION_STORAGE_KEY = "etax-agent-connection";
const CONNECTION_KEY_STORAGE_KEY = "etax-agent-connection-key";

/** 保持中の接続設定を読む（キーはセッション保存から）。 */
export const loadAgentConnection = (): AgentConnectionConfig => {
  let baseUrl = "";
  let model = "";
  let apiKey = "";
  const raw = readMemoryItem(userScopedKey(CONNECTION_STORAGE_KEY));
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as Partial<AgentConnectionConfig>;
      baseUrl = typeof parsed.baseUrl === "string" ? parsed.baseUrl : "";
      model = typeof parsed.model === "string" ? parsed.model : "";
    } catch {
      // 読めない値では未設定として扱う
    }
  }
  try {
    apiKey = sessionStorage.getItem(userScopedKey(CONNECTION_KEY_STORAGE_KEY)) ?? "";
  } catch {
    apiKey = "";
  }
  return { baseUrl, model, apiKey };
};

/** 接続設定を保持する（baseUrl / model はメモリ内、キーはセッション保存のみ）。 */
export const saveAgentConnection = (config: AgentConnectionConfig): void => {
  writeMemoryItem(
    userScopedKey(CONNECTION_STORAGE_KEY),
    JSON.stringify({ baseUrl: config.baseUrl, model: config.model }),
  );
  try {
    const keyStorageKey = userScopedKey(CONNECTION_KEY_STORAGE_KEY);
    if (config.apiKey) sessionStorage.setItem(keyStorageKey, config.apiKey);
    else sessionStorage.removeItem(keyStorageKey);
  } catch {
    // 保存できなくてもこのセッションでは有効にする
  }
};

/** セッション保存の APIキーを消す（ログアウト時）。 */
export const clearStoredAgentApiKey = (): void => {
  try {
    sessionStorage.removeItem(userScopedKey(CONNECTION_KEY_STORAGE_KEY));
  } catch {
    // 消せない環境ではそのまま
  }
};
