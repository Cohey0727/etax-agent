import { style } from "@vanilla-extract/css";
import { theme } from "@configs";

const styles = {
  mono: style({
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
    fontSize: theme.fontSizes.xs,
  }),
  // ルール編集行の正規表現入力。行の幅いっぱいに広げる。
  rulePatternInput: style({
    flex: 1,
    minWidth: 0,
  }),
};

export default styles;
