import { ChatMessage, ChatRole } from "@types";
import { readMemoryItem, userScopedKey, writeMemoryItem } from "./userStorage";

/** 保存された過去の会話（クリア時にアーカイブされる）。 */
export interface ChatSession {
  id: string;
  /** 保存日時（ISO文字列） */
  savedAt: string;
  messages: ChatMessage[];
}

const CURRENT_KEY = "etax-agent-chat-current";
const SESSIONS_KEY = "etax-agent-chat-sessions";
// 履歴の保持上限。古いものから落とす。
const MAX_SESSIONS = 50;

const parseMessages = (raw: string | null): ChatMessage[] => {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (m): m is ChatMessage =>
        typeof m === "object" &&
        m !== null &&
        (m as ChatMessage).role !== undefined &&
        ((m as ChatMessage).role === ChatRole.User ||
          (m as ChatMessage).role === ChatRole.Assistant) &&
        typeof (m as ChatMessage).content === "string",
    );
  } catch {
    return [];
  }
};

/** 進行中の会話（画面を開いている間だけ保持する）。 */
export const loadCurrentMessages = (): ChatMessage[] =>
  parseMessages(readMemoryItem(userScopedKey(CURRENT_KEY)));

export const saveCurrentMessages = (messages: ChatMessage[]): void => {
  writeMemoryItem(userScopedKey(CURRENT_KEY), JSON.stringify(messages));
};

/** アーカイブ済みの過去の会話一覧（新しい順）。 */
export const loadChatSessions = (): ChatSession[] => {
  const raw = readMemoryItem(userScopedKey(SESSIONS_KEY));
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (s): s is { id: string; savedAt: string; messages: unknown } =>
          typeof s === "object" &&
          s !== null &&
          typeof (s as ChatSession).id === "string" &&
          typeof (s as ChatSession).savedAt === "string",
      )
      .map((s) => ({
        id: s.id,
        savedAt: s.savedAt,
        messages: parseMessages(JSON.stringify(s.messages)),
      }))
      .filter((s) => s.messages.length > 0);
  } catch {
    return [];
  }
};

const saveChatSessions = (sessions: ChatSession[]): void => {
  writeMemoryItem(userScopedKey(SESSIONS_KEY), JSON.stringify(sessions));
};

/** 現在の会話を履歴へアーカイブし、新しい一覧を返す。 */
export const archiveChatSession = (messages: ChatMessage[]): ChatSession[] => {
  if (messages.length === 0) return loadChatSessions();
  const session: ChatSession = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    savedAt: new Date().toISOString(),
    messages,
  };
  const next = [session, ...loadChatSessions()].slice(0, MAX_SESSIONS);
  saveChatSessions(next);
  return next;
};
