import { style } from "@vanilla-extract/css";
import { theme } from "@configs";

const styles = {
  addGrid: style({
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
    gap: theme.space.sm,
    alignItems: "end",
  }),
};

export default styles;
