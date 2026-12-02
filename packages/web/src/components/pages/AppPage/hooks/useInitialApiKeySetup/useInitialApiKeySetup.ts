import { useEffect, useRef, useState } from "react";
import { claimInitialApiKey, takeInitialApiKey } from "@utils";

/**
 * useInitialApiKeySetup.ts — 初回 API キーのセットアップ表示（AppPage 用フック）。
 *
 * サインアップ直後の初回到達でだけ、MCP セットアップ表示用のキーを返す。
 * サインアップ応答から預けたキーがあればそれを出し、無ければサーバーへ
 * 一度だけ提示を受けにいく（OAuth 等の応答に平文を載せられない経路の
 * 受け口）。提示済み管理はサーバー側にあるため、2回目以降は何も起きない。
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

  return { setupApiKey, closeSetup: () => setSetupApiKey(null) };
}
