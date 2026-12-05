import { style } from "@vanilla-extract/css";
import { theme } from "@configs";

const styles = {
  // 金額は右寄せ＋等幅数字で桁を揃える。
  amount: style({
    fontVariantNumeric: "tabular-nums",
    whiteSpace: "nowrap",
  }),
  // 科目内訳の割合バー。土台の線の上に金額比で色を伸ばす。
  barTrack: style({
    height: "6px",
    borderRadius: theme.borderRadius.pill,
    background: theme.color.lineSoft,
    overflow: "hidden",
  }),
  barFillIncome: style({
    height: "100%",
    borderRadius: theme.borderRadius.pill,
    background: theme.color.accent,
  }),
  barFillExpense: style({
    height: "100%",
    borderRadius: theme.borderRadius.pill,
    background: theme.color.negative,
  }),
};

export default styles;
