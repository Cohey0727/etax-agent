import { useCallback, useSyncExternalStore } from "react";

/**
 * 任意のメディアクエリの一致を購読する（アプリ枠の 900px での縦積みの切り替え用）。
 * 900px は configs/mediaquery のブレークポイントに無いため、atoms の useMediaQuery
 * （ブレークポイント指定）とは別に持つ。
 */
export const useMatchMedia = (query: string): boolean => {
  const subscribe = useCallback(
    (onStoreChange: () => void) => {
      if (typeof window === "undefined") return () => {};
      const media = window.matchMedia(query);
      media.addEventListener("change", onStoreChange);
      return () => media.removeEventListener("change", onStoreChange);
    },
    [query],
  );
  const getSnapshot = useCallback(
    () => (typeof window !== "undefined" ? window.matchMedia(query).matches : false),
    [query],
  );
  return useSyncExternalStore(subscribe, getSnapshot, () => false);
};
