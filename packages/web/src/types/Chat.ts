/**
 * チャットの送信キー（設定画面で切り替え）。
 * enter: Enterで送信（Shift+Enterで改行）。
 * modEnter: ⌘+Enter（WindowsはCtrl+Enter）で送信（Enterで改行）。
 * どちらのモードでも、日本語入力の変換確定Enterでは送信しない。
 */
export type SendKeyMode = "enter" | "modEnter";

export { ChatRole } from "@etax/shared";
export type { ChatAttachmentRef, ChatMessage, ChatToolCall } from "@etax/shared";

/**
 * 設定画面「外部接続」から入れる AI 接続の上書き。空文字の項目はサーバー側の設定を使う。
 * チャット送信時に、入っている項目だけを agentConfig として送る。
 */
export interface AgentConnectionConfig {
  baseUrl: string;
  model: string;
  apiKey: string;
}
