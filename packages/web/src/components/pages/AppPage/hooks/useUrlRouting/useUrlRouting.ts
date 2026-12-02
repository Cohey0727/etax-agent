import { useEffect, useRef } from "react";
import { AppView, FilingTab } from "@types";
import { parsePath, pathForView } from "@utils";
import { appViews } from "../../appViews";

/**
 * useUrlRouting.ts — 画面・年度・確定申告タブと URL の連動（AppPage 用フック）。
 *
 * 状態を URL へ反映し、ブラウザの戻る/進むに合わせて状態を復元する。
 * 初回だけ履歴を汚さず置き換える。帳簿を読み終えるまでは年度が
 * 決まらない（取引のある年度から選び直される）ので反映しない。
 * 読み込み中に反映すると、仮の年度の履歴が積まれ、「戻る」でその
 * 年度が保存されてしまう。
 */
export function useUrlRouting(options: {
  activeView: AppView;
  year: number;
  filingTab: FilingTab;
  ledgerLoading: boolean;
  onViewChange: (view: AppView) => void;
  onYearChange: (year: number) => void;
  onFilingTabChange: (tab: FilingTab) => void;
}): void {
  const {
    activeView,
    year,
    filingTab,
    ledgerLoading,
    onViewChange,
    onYearChange,
    onFilingTabChange,
  } = options;
  const firstUrlSyncRef = useRef(true);

  useEffect(() => {
    if (ledgerLoading) return;
    const path = pathForView(activeView, year, filingTab);
    if (window.location.pathname !== path) {
      if (firstUrlSyncRef.current) {
        window.history.replaceState(null, "", path);
      } else {
        window.history.pushState(null, "", path);
      }
    }
    firstUrlSyncRef.current = false;
  }, [activeView, year, filingTab, ledgerLoading]);

  useEffect(() => {
    const onPopState = () => {
      const route = parsePath(window.location.pathname);
      if (!route || !appViews.some((view) => view.id === route.view)) return;
      onViewChange(route.view);
      if (route.year) onYearChange(route.year);
      if (route.filingTab) onFilingTabChange(route.filingTab);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [onViewChange, onYearChange, onFilingTabChange]);
}
