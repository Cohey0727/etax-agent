import { useEffect, useRef, useState } from "react";
import { claimInitialApiKey, dismissInitialApiKey, takeInitialApiKey } from "@utils";

/**
 * useInitialApiKeySetup.ts — 初回 API キーのセットアップ表示（AppPage 用フック）。
 *
 * サインアップ直後の初回到達でだけ、MCP セットアップ表示用のキーを返す。
 * サインアップ応答から預けたキーがあればそれを出し、無ければサーバーへ
 * 提示を受けにいく（OAuth 等の応答に平文を載せられない経路の受け口）。
 * 記録は「開いた」ではなく「閉じた」で取る: 表示しただけではサーバー側に
 * 何も残らず、閉じる前の再読み込みではまた表示される。閉じたときに
 * 提示終了（dismiss）を送って初めて記録され、以後は表示されない。
 */
export function useInitialApiKeySetup(
  authChecked: boolean,
  loginRequired: boolean,
  authUserId: number | null,
): { setupApiKey: string | null; closeSetup: () => void } {
  const [setupApiKey, setSetupApiKey] = useState<string | null>(null);
  const initialKeyCheckedUserRef = useRef<number | null>(null);

  useEffect(() => {
    if (!authChecked || loginRequired || authUserId === null) return;
    if (initialKeyCheckedUserRef.current === authUserId) return;
    initialKeyCheckedUserRef.current = authUserId;
    const stashed = takeInitialApiKey(authUserId);
    if (stashed) {
      setSetupApiKey(stashed);
      return;
    }
    let cancelled = false;
    void claimInitialApiKey()
      .then((created) => {
        if (!cancelled && created) setSetupApiKey(created.key);
      })
      .catch(() => {
        // 提示を受けられない場合は通常表示のまま（設定画面が正規経路）
      });
    return () => {
      cancelled = true;
    };
  }, [authChecked, loginRequired, authUserId]);

  const closeSetup = () => {
    setSetupApiKey(null);
    // 閉じたことをサーバーへ記録する（提示済みになり、平文の保持が消える）。
    // 失敗しても画面は閉じる。その場合は記録が残らないため、次回また表示される。
    void dismissInitialApiKey().catch(() => {
      // 記録に失敗した場合は次回表示に委ねる
    });
  };

  return { setupApiKey, closeSetup };
}
