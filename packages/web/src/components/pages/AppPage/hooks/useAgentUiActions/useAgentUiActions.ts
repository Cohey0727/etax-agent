import { AgentUiAction } from "@etax/shared";
import { useState } from "react";
import { AppView, ThemeMode } from "@types";
import { applyDeductionPatchToSaved } from "@utils";
import { agentScreenViews, withEntryIds } from "../../AppPage.utils";

interface UseAgentUiActionsOptions {
  onYearChange: (year: number) => void;
  onReloadTransactions: () => void;
  onThemeModeChange: (mode: ThemeMode) => void;
  onNavigate: (view: AppView) => void;
}

/**
 * useAgentUiActions.ts — エージェントのツール実行から導いた画面操作を反映する（AppPage 用フック）。
 *
 * 控除入力の変更や画面の読み直しは、表示中の画面の key を変えて作り直させる。
 * viewRefreshKey は控除入力の変更（全画面に影響）、viewReloads は影響を受けた
 * 画面ごとの読み直し回数で、影響の無い画面（入力途中の設定など）は作り直さない。
 */
export function useAgentUiActions({
  onYearChange,
  onReloadTransactions,
  onThemeModeChange,
  onNavigate,
}: UseAgentUiActionsOptions) {
  const [viewRefreshKey, setViewRefreshKey] = useState(0);
  const [viewReloads, setViewReloads] = useState<Partial<Record<AppView, number>>>({});

  const handleUiAction = (action: AgentUiAction) => {
    switch (action.type) {
      case "setYear":
        onYearChange(action.year);
        return;
      case "applyDeductions":
        // エージェントの控除変更を、サーバーの保存値に当てて保存する。保存が
        // 終わってから画面を読み直させる（先に読み直すと変更前の値が出る）。
        void applyDeductionPatchToSaved(action.year, withEntryIds(action.patch)).then((ok) => {
          if (ok) setViewRefreshKey((v) => v + 1);
        });
        return;
      case "reloadView": {
        const view = agentScreenViews[action.screen];
        setViewReloads((current) => ({ ...current, [view]: (current[view] ?? 0) + 1 }));
        return;
      }
      case "reloadTransactions":
        onReloadTransactions();
        return;
      case "setTheme":
        onThemeModeChange(action.mode);
        return;
      case "navigate":
        onNavigate(agentScreenViews[action.screen]);
        return;
      default: {
        const unreachable: never = action;
        return unreachable;
      }
    }
  };

  return { viewRefreshKey, viewReloads, handleUiAction };
}
