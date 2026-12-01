/**
 * initialApiKey.ts — サインアップ応答で受け取った初回 API キーの受け渡し（utils）。
 *
 * 平文キーはサインアップ完了の応答でしか存在しないため、ログイン画面が
 * メモリ内に預け、AppPage が初回到達時に取り出して MCP セットアップ
 * 画面に出す。保持はメモリ内に限り、ユーザーIDと組で持ち、取り出しは
 * 本人のものだけに限定する。再読み込み等で平文を失った場合は、初回キー
 * 提示の claim（サーバー側の提示済み管理つき）が受け口になる。
 * サーバー側でも提示は一度きり（提示済み管理）なので、ここに残っていても
 * 再表示の経路にはならない。
 */

interface StashedInitialApiKey {
  userId: number;
  key: string;
}

let stashed: StashedInitialApiKey | null = null;

/** サインアップ応答の初回キーを預ける（ログイン画面から呼ぶ）。 */
export function stashInitialApiKey(userId: number, key: string): void {
  stashed = { userId, key };
}

/** 預けた初回キーを取り出す（取り出しと同時に消す）。本人の分が無ければ null。 */
export function takeInitialApiKey(userId: number): string | null {
  const current = stashed;
  stashed = null;
  if (!current || current.userId !== userId || current.key === "") return null;
  return current.key;
}
