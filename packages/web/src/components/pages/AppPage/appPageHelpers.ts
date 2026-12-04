import { AgentScreen, BreakdownEntry, DeductionPatch } from "@etax/shared";
import { AppView } from "@types";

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
