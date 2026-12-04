import { useCallback, useSyncExternalStore } from "react";
import { Breakpoint, mediaquery } from "@configs";

/**
 * 指定ブレークポイント以上の幅かどうかを返す。
 * matchMedia は外部ストア（ブラウザのビューポート）として購読する。
 */
export function useMediaQuery(breakpoint: Breakpoint): boolean {
  const query = mediaquery[breakpoint];
  const subscribe = useCallback(
    (onStoreChange: () => void) => {
      if (typeof window === "undefined") return () => {};
      const mql = window.matchMedia(query);
      mql.addEventListener("change", onStoreChange);
      return () => mql.removeEventListener("change", onStoreChange);
    },
    [query],
  );
  const getSnapshot = useCallback(
    () => (typeof window !== "undefined" ? window.matchMedia(query).matches : false),
    [query],
  );
  return useSyncExternalStore(subscribe, getSnapshot, () => false);
}
