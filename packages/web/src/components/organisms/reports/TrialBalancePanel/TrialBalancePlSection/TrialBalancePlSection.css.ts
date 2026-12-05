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
  // 損益計算書の表。科目＋当年・前年・増減の3つの金額列。
  plRow: style({
    ...rowBase,
    gridTemplateColumns: "minmax(9rem, 1fr) repeat(3, minmax(6.5rem, 9rem))",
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
  subtotalRow: style({
    fontWeight: theme.fontWeight.semibold,
  }),
  totalRow: style({
    borderBottom: "none",
    borderTop: `2px solid ${theme.color.borderStrong}`,
    fontWeight: theme.fontWeight.semibold,
  }),
  // ドリルダウンできる科目名（帳簿へ遷移するボタン）。
  categoryButton: style({
    background: "none",
    border: "none",
    padding: 0,
    font: "inherit",
    textAlign: "left",
    color: theme.color.accent,
    cursor: "pointer",
    whiteSpace: "nowrap",
    selectors: {
      "&:hover": { textDecoration: "underline" },
    },
  }),
};

export default styles;
