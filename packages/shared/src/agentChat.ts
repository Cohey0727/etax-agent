/**
 * agentChat.ts — エージェントとの会話の発言（画面に表示し、会話履歴に保存する形）。
 * Web と native が共通で使う。
 */

export const ChatRole = {
  User: "user",
  Assistant: "assistant",
} as const;

export type ChatRole = (typeof ChatRole)[keyof typeof ChatRole];

/** エージェントが使ったツールの記録（助手の発言に添えて表示する）。 */
export interface ChatToolCall {
  name: string;
  arguments: Record<string, unknown>;
}

/** チャットに添付したファイルの表示用参照（名前と形式だけ。実データは会話に保持しない）。 */
export interface ChatAttachmentRef {
  name: string;
  mimeType: string;
}

export interface ChatMessage {
  role: ChatRole;
  content: string;
  /** その発言でエージェントが使ったツール（助手の発言のみ）。 */
  toolCalls?: ChatToolCall[];
  /** その発言に添付したファイル（ユーザーの発言のみ、表示用）。 */
  attachments?: ChatAttachmentRef[];
}
