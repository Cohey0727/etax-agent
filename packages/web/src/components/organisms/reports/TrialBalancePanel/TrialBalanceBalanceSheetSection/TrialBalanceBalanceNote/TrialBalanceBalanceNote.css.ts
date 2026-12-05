import { style } from "@vanilla-extract/css";
import { theme } from "@configs";

const styles = {
  // マイナスの金額（赤字・貸借の不一致）。
  amountNegative: style({
    color: theme.color.negative,
  }),
};

export default styles;
