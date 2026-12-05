import { style } from "@vanilla-extract/css";
import { theme } from "@configs";

const styles = {
  // 珠の単色フィル（トークン）。
  fillAccent: style({ fill: theme.color.accent }),
  fillLavender: style({ fill: theme.color.lavender }),
  fillOnNavy: style({ fill: theme.color.onNavy }),
  fillNavy: style({ fill: theme.color.navy }),
};

export default styles;
