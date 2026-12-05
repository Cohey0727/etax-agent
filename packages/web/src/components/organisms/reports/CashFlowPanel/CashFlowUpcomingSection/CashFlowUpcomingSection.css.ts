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
  tableScroll: style({
    overflowX: "auto",
  }),
  // 入金予定の表。予定月・取引先・番号・期日・状態・残額。
  receiptRow: style({
    ...rowBase,
    gridTemplateColumns:
      "minmax(5.5rem, 0.7fr) minmax(9rem, 1.4fr) minmax(6rem, 0.8fr) minmax(6.5rem, 0.8fr) minmax(5.5rem, 0.7fr) minmax(6.5rem, 0.9fr)",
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
  overdueLabel: style({
    color: theme.color.negative,
    fontWeight: theme.fontWeight.semibold,
  }),
};

export default styles;
