import { style } from "@vanilla-extract/css";
import { mediaquery, theme } from "@configs";

const rowBase = {
  display: "grid",
  gap: theme.space.xs,
  fontSize: theme.fontSizes.xs,
  paddingTop: theme.space.xs,
  paddingBottom: theme.space.xs,
  borderBottom: `1px solid ${theme.color.lineSoft}`,
  fontVariantNumeric: "tabular-nums",
  whiteSpace: "nowrap",
  "@media": {
    [mediaquery.sm]: {
      fontSize: "inherit",
      gap: theme.space.sm,
    },
  },
} as const;

const styles = {
  // マイナスの金額（残高不足など）。
  amountNegative: style({
    color: theme.color.negative,
  }),
  tableScroll: style({
    overflowX: "auto",
  }),
  // 月次表。月＋実績2列＋予定・増減・月末残高。
  monthRow: style({
    ...rowBase,
    gridTemplateColumns: "minmax(7rem, 1fr) repeat(5, minmax(6rem, 1fr))",
  }),
  headRow: style({
    color: theme.color.muted,
    "@media": {
      [mediaquery.sm]: { fontSize: theme.fontSizes.sm },
    },
    borderBottom: `1px solid ${theme.color.borderStrong}`,
  }),
  cell: style({
    textAlign: "right",
  }),
  totalRow: style({
    borderBottom: "none",
    borderTop: `2px solid ${theme.color.borderStrong}`,
    fontWeight: theme.fontWeight.semibold,
  }),
  phaseLabel: style({
    color: theme.color.muted,
    fontSize: theme.fontSizes.xs,
    marginLeft: theme.space.xs,
  }),
};

export default styles;
