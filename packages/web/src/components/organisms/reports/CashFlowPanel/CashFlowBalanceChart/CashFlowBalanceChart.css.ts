import { style } from "@vanilla-extract/css";
import { theme } from "@configs";

const styles = {
  // 残高推移のバーチャート。
  chart: style({
    display: "flex",
    alignItems: "flex-end",
    gap: theme.space.xs,
    height: "9rem",
    paddingTop: theme.space.sm,
  }),
  chartColumn: style({
    flex: 1,
    display: "flex",
    flexDirection: "column",
    justifyContent: "flex-end",
    height: "100%",
    minWidth: 0,
  }),
  chartBar: style({
    background: theme.color.accent,
    borderRadius: "4px 4px 0 0",
    minHeight: "2px",
  }),
  chartBarNegative: style({
    background: theme.color.negative,
    borderRadius: "0 0 4px 4px",
    minHeight: "2px",
  }),
  chartLabel: style({
    color: theme.color.muted,
    fontSize: theme.fontSizes.xs,
    textAlign: "center",
    paddingTop: theme.space.xs,
    whiteSpace: "nowrap",
  }),
};

export default styles;
