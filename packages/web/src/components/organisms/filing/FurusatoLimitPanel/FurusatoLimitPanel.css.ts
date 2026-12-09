import { style } from "@vanilla-extract/css";
import { theme } from "@configs";

const styles = {
  // グループ見出し。
  subhead: style({
    fontWeight: theme.fontWeight.semibold,
    color: theme.color.textSubtle,
  }),
};

export default styles;
