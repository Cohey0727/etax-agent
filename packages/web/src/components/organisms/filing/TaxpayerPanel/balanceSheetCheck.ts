import { DeductionState, buildTrialBalanceSheet, isBalanceSheetEmpty } from "@etax/shared";

/** 貸借対照表の貸借が一致していない側（「期首・期末」など）。入力が無い・一致していれば null。 */
export function balanceSheetUnbalancedSides(
  balanceSheet: DeductionState["balanceSheet"],
  incomeBeforeBlue: number,
): string | null {
  if (!balanceSheet || isBalanceSheetEmpty(balanceSheet)) return null;
  const sheet = buildTrialBalanceSheet(balanceSheet, incomeBeforeBlue);
  const sides: string[] = [];
  if (!sheet.opening_balanced) sides.push("期首");
  if (!sheet.closing_balanced) sides.push("期末");
  return sides.length > 0 ? sides.join("・") : null;
}
