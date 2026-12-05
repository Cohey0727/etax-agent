import { style } from "@vanilla-extract/css";
import { theme } from "@configs";

const styles = {
  // サマリ帯（件数・取得価額・償却費・期末簿価）の並び。
  statGrid: style({
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
    gap: theme.space.md,
  }),
  // 少額特例の使用状況バー。
  progressTrack: style({
    width: "100%",
    height: "10px",
    borderRadius: theme.borderRadius.pill,
    background: theme.color.accentSoft,
    overflow: "hidden",
  }),
  progressFill: style({
    height: "100%",
    borderRadius: theme.borderRadius.pill,
    background: `linear-gradient(90deg, ${theme.color.gradientStart}, ${theme.color.accent})`,
    transition: "width 0.6s cubic-bezier(0.34, 1.56, 0.64, 1)",
  }),
  progressFillExceeded: style({
    background: theme.color.negative,
  }),
};

export default styles;
