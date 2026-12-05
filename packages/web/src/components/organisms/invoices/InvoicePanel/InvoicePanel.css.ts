import { style } from "@vanilla-extract/css";
import { theme } from "@configs";

const styles = {
  // 検索バーの並び。
  searchGrid: style({
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
    gap: theme.space.md,
    alignItems: "end",
  }),
  fieldLabel: style({
    display: "block",
    fontSize: "14px",
    color: theme.color.muted,
    marginBottom: "4px",
  }),
};

export default styles;
