import { style } from "@vanilla-extract/css";
import { theme, mediaquery } from "@configs";

const styles = {
  // 比較ブロックの見出し。
  title: style({
    fontWeight: theme.fontWeight.semibold,
    color: theme.color.textSubtle,
  }),
  // 前回値 → 現在値の金額表示。桁を揃えるため等幅寄りにする。
  amount: style({
    fontVariantNumeric: "tabular-nums",
  }),
  // 差額（変更なし）。
  delta: style({
    minWidth: "64px",
    textAlign: "right",
    color: theme.color.muted,
    fontVariantNumeric: "tabular-nums",
    "@media": {
      // 狭い画面では差額欄の最小幅を緩め、金額表示がはみ出さないようにする。
      [mediaquery.sm]: { minWidth: "96px" },
    },
  }),
  // 差額（変更あり）。目立たせる。
  deltaChanged: style({
    minWidth: "64px",
    textAlign: "right",
    color: theme.color.accentText,
    fontWeight: theme.fontWeight.semibold,
    fontVariantNumeric: "tabular-nums",
    "@media": {
      [mediaquery.sm]: { minWidth: "96px" },
    },
  }),
};

export default styles;
