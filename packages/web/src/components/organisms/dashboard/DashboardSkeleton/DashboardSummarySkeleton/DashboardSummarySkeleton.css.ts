import { style } from "@vanilla-extract/css";
import { theme } from "@configs";

const styles = {
  // 所得サマリーのカードグリッド（DashboardIncomeSummary と同じ）。
  statGrid: style({
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
    gap: theme.space.md,
  }),
};

export default styles;
