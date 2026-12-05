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
  // 貸借対照表の表。科目＋期首・期末。
  bsRow: style({
    ...rowBase,
    gridTemplateColumns: "minmax(9rem, 1fr) repeat(2, minmax(7rem, 11rem))",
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
