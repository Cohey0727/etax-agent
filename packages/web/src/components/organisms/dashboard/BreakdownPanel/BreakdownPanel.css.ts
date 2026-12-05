import { style } from "@vanilla-extract/css";
import { theme, mediaquery } from "@configs";

const styles = {
  // 収入と支出を横並びにする（狭い画面では縦積み）。
  grid: style({
    display: "grid",
    gridTemplateColumns: "1fr",
    gap: theme.space.lg,
    "@media": {
      [mediaquery.lg]: { gridTemplateColumns: "1fr 1fr" },
    },
  }),
};

export default styles;
