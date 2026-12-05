import { style } from "@vanilla-extract/css";
import { theme } from "@configs";

const styles = {
  // 区分ごとの差引の小計行。
  subtotalRow: style({
    borderTop: `1px solid ${theme.color.borderStrong}`,
    paddingTop: theme.space.sm,
    fontWeight: theme.fontWeight.semibold,
  }),
  // 金額は右寄せ＋等幅数字で桁を揃える。
  amount: style({
    fontVariantNumeric: "tabular-nums",
    whiteSpace: "nowrap",
  }),
};

export default styles;
