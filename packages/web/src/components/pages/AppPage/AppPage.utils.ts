/**
 * AppPage.utils.ts — エージェントの画面操作・控除パッチの変換と、テーマの適用。
 * テーマの選択はメモリ内にだけ持ち、初期値は端末設定に合わせる。
 */
import { AgentScreen, BreakdownEntry, DeductionPatch } from "@etax/shared";
import { AppView, ThemeMode } from "@types";

/** エージェントの画面操作の対象 → この画面の表示切替。 */
export const agentScreenViews = {
  dashboard: AppView.Dashboard,
  ledger: AppView.Ledger,
  receipt: AppView.Receipt,
  filing: AppView.Filing,
  taxpayer: AppView.Taxpayer,
  settings: AppView.Settings,
} as const satisfies Record<AgentScreen, AppView>;

/** エージェント由来の控除パッチの内訳に、保存用の id を補う。 */
export const withEntryIds = (patch: DeductionPatch): DeductionPatch => {
  if (!patch.entries) return patch;
  const entries: DeductionPatch["entries"] = {};
  for (const [key, list] of Object.entries(patch.entries)) {
    if (!list) continue;
    entries[key as keyof typeof entries] = list.map(
      (e, i): BreakdownEntry => ({
        id: e.id || `agent-${key}-${i}`,
        recipient: e.recipient ?? "",
        amount: typeof e.amount === "number" ? e.amount : 0,
      }),
    );
  }
  return { ...patch, entries };
};

const DARK_SCHEME_QUERY = "(prefers-color-scheme: dark)";

export const applyThemeMode = (mode: ThemeMode) => {
  const dark =
    mode === "dark" || (mode === "system" && window.matchMedia(DARK_SCHEME_QUERY).matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
};

/** 端末の外観設定が変わるたびに「端末に合わせる」のテーマを適用し直す。解除する関数を返す。 */
export const followSystemTheme = (): (() => void) => {
  const media = window.matchMedia(DARK_SCHEME_QUERY);
  const onChange = () => applyThemeMode("system");
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
};
