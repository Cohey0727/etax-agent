import { style } from "@vanilla-extract/css";
import { theme, mediaquery } from "@configs";

const styles = {
  row: style({
    display: "grid",
    gridTemplateColumns: "1fr",
    alignItems: "center",
    gap: theme.space.sm,
    "@media": {
      [mediaquery.sm]: { gridTemplateColumns: "1fr 180px" },
    },
  }),
  description: style({
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  }),
};

export default styles;
