import { style } from "@vanilla-extract/css";
import { mediaquery, theme } from "@configs";

const rowBase = {
  display: "grid",
  gridTemplateColumns: "minmax(8rem, 1fr) repeat(2, minmax(7rem, 11rem))",
  gap: theme.space.xs,
  fontSize: theme.fontSizes.xs,
  alignItems: "center",
  paddingTop: theme.space.xs,
  paddingBottom: theme.space.xs,
  borderBottom: `1px solid ${theme.color.lineSoft}`,
  fontVariantNumeric: "tabular-nums",
  "@media": {
    [mediaquery.sm]: {
      fontSize: "inherit",
      gap: theme.space.sm,
    },
  },
} as const;

const styles = {
  row: style(rowBase),
  cell: style({
    textAlign: "right",
  }),
  totalRow: style({
    borderBottom: "none",
    borderTop: `2px solid ${theme.color.borderStrong}`,
    fontWeight: theme.fontWeight.semibold,
  }),
};

export default styles;
