/**
 * initialApiKey.ts — サインアップ応答で受け取った初回 API キーの受け渡し（utils）。
 *
 * 平文キーはサインアップ完了の応答でしか存在しないため、ログイン画面が
 * セッション保存へ預け、AppPage が初回到達時に取り出して MCP セットアップ
 * 画面に出す。預け先は sessionStorage（タブを閉じれば消える）に限り、
 * ユーザーIDと組で持ち、取り出しは本人のものだけに限定する。
 * サーバー側でも提示は一度きり（提示済み管理）なので、ここに残っていても
 * 再表示の経路にはならない。
 */

const INITIAL_API_KEY_STORAGE_KEY = "etax-initial-api-key";

interface StashedInitialApiKey {
  userId: number;
  key: string;
}

/** サインアップ応答の初回キーを預ける（ログイン画面から呼ぶ）。 */
export function stashInitialApiKey(userId: number, key: string): void {
  try {
    const value: StashedInitialApiKey = { userId, key };
    sessionStorage.setItem(INITIAL_API_KEY_STORAGE_KEY, JSON.stringify(value));
  } catch {
    // 保存できない環境では受け渡しを諦める（初回到達時の claim が受け口になる）
  }
}

/** 預けた初回キーを取り出す（取り出しと同時に消す）。本人の分が無ければ null。 */
export function takeInitialApiKey(userId: number): string | null {
  try {
    const raw = sessionStorage.getItem(INITIAL_API_KEY_STORAGE_KEY);
    if (!raw) return null;
    sessionStorage.removeItem(INITIAL_API_KEY_STORAGE_KEY);
    const parsed = JSON.parse(raw) as Partial<StashedInitialApiKey>;
    if (parsed.userId !== userId || typeof parsed.key !== "string" || parsed.key === "") {
      return null;
    }
    return parsed.key;
  } catch {
    return null;
  }
}
