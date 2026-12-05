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
  // マイナスの金額（赤字・貸借の不一致）。
  amountNegative: style({
    color: theme.color.negative,
  }),
  tableScroll: style({
    overflowX: "auto",
  }),
  // 月次推移の表。月＋当年4列＋前年3列。
  monthRow: style({
    ...rowBase,
    gridTemplateColumns: "2.5rem repeat(7, minmax(5.5rem, 1fr))",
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
};

export default styles;
