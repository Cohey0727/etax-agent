import { useEffect, useRef, useState } from "react";
import { claimInitialApiKey, dismissInitialApiKey, takeInitialApiKey } from "@utils";

/**
 * useInitialApiKeySetup.ts — 初回 API キーのセットアップ表示（AppPage 用フック）。
 *
 * サインアップ直後の初回到達でだけ、MCP セットアップ表示用のキーを返す。
 * サインアップ応答から預けたキーがあればそれを出し、無ければサーバーへ
 * 提示を受けにいく（OAuth 等の応答に平文を載せられない経路の受け口）。
 * キーは必ず userId と組で保持し、別アカウントへの切り替わり時に前のユーザーの
 * 平文キーが残らないようにする。
 */
export function useInitialApiKeySetup(
  authChecked: boolean,
  loginRequired: boolean,
  authUserId: number | null,
): { setupApiKey: string | null; closeSetup: () => void } {
  const [setupKey, setSetupKey] = useState<{ userId: number; key: string } | null>(null);
  const completedUserRef = useRef<number | null>(null);

  useEffect(() => {
    if (!authChecked || loginRequired || authUserId === null) {
      completedUserRef.current = null;
      return;
    }
    if (completedUserRef.current === authUserId) return;
    let cancelled = false;
    const stashed = takeInitialApiKey(authUserId);
    if (stashed) {
      completedUserRef.current = authUserId;
      queueMicrotask(() => {
        if (!cancelled) setSetupKey({ userId: authUserId, key: stashed });
      });
      return () => {
        cancelled = true;
      };
    }
    void claimInitialApiKey()
      .then((created) => {
        if (cancelled) return;
        completedUserRef.current = authUserId;
        if (created) setSetupKey({ userId: authUserId, key: created.key });
      })
      .catch(() => {
        // 提示を受けられない場合は通常表示のまま（設定画面が正規経路）
      });
    return () => {
      cancelled = true;
    };
  }, [authChecked, loginRequired, authUserId]);

  const closeSetup = () => {
    setSetupKey(null);
    // 閉じたことをサーバーへ記録する（提示済みになり、平文の保持が消える）。
    // 失敗しても画面は閉じる。その場合は記録が残らないため、次回また表示される。
    void dismissInitialApiKey().catch(() => {
      // 記録に失敗した場合は次回表示に委ねる
    });
  };

  const setupApiKey =
    authUserId !== null && setupKey?.userId === authUserId ? setupKey.key : null;
  return { setupApiKey, closeSetup };
}
