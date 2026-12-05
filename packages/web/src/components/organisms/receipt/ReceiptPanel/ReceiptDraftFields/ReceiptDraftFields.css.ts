import { style } from "@vanilla-extract/css";
import { theme, mediaquery } from "@configs";

const styles = {
  fieldRow: style({
    display: "grid",
    gridTemplateColumns: "1fr",
    alignItems: "center",
    gap: theme.space.sm,
    "@media": {
      [mediaquery.sm]: { gridTemplateColumns: "120px 1fr" },
    },
  }),
};

export default styles;
