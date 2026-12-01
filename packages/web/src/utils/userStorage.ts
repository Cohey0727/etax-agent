/**
 * userStorage.ts — 端末内の一時保存のユーザー分離（utils）。
 *
 * 会話・外部接続設定のような一時状態はメモリ内にだけ持つ（永続化は
 * しない）。ブラウザを共有する別アカウントの値と混ざらないよう、
 * ログイン中のユーザーIDでキーを名前空間化する。ユーザー未確定
 * （認証オフのローカル運用）では名前空間を付けないキーを使う
 * （単一ユーザー前提）。
 */

let currentUserId: number | null = null;

/** ログイン中のユーザーIDを設定する（ログアウト時は null）。 */
export const setStorageUserId = (userId: number | null): void => {
  currentUserId = userId;
};

/** ベースキーを現在のユーザーの名前空間へ寄せる。 */
export const userScopedKey = (baseKey: string): string =>
  currentUserId === null ? baseKey : `${baseKey}:u${currentUserId}`;

/** メモリ内の一時保存。画面を開いている間だけ値を保持する。 */
const memoryItems = new Map<string, string>();

export const readMemoryItem = (key: string): string | null => memoryItems.get(key) ?? null;

export const writeMemoryItem = (key: string, value: string): void => {
  memoryItems.set(key, value);
};

export const removeMemoryItem = (key: string): void => {
  memoryItems.delete(key);
};

/**
 * 現在のユーザーの名前空間キーをすべて消す（ログアウト時）。
 * 次に別アカウントが同じブラウザで開いても、前のユーザーの
 * 一時状態が読まれないようにする。
 */
export const clearCurrentUserStorage = (): void => {
  if (currentUserId === null) return;
  const suffix = `:u${currentUserId}`;
  for (const key of [...memoryItems.keys()]) {
    if (key.endsWith(suffix)) memoryItems.delete(key);
  }
};
