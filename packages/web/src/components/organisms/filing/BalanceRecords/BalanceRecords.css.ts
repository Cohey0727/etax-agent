import { style } from "@vanilla-extract/css";
import { mediaquery, theme } from "@configs";

const styles = {
  // 対象レコードの表。日付・摘要・科目・区分・税区分・金額を等幅数字で揃える。
  recordRow: style({
    display: "grid",
    gridTemplateColumns: "4.6rem minmax(0, 1fr) 4.6rem 2.6rem 5.6rem",
    gap: theme.space.xs,
    fontSize: theme.fontSizes.xs,
    paddingTop: theme.space.xs,
    paddingBottom: theme.space.xs,
    borderBottom: `1px solid ${theme.color.lineSoft}`,
    fontVariantNumeric: "tabular-nums",
    alignItems: "baseline",
    "@media": {
      [mediaquery.sm]: {
        gridTemplateColumns: "5.4rem minmax(0, 1fr) 6rem 3rem 5.4rem 6.5rem",
        fontSize: "inherit",
        gap: theme.space.sm,
      },
    },
  }),
  recordHead: style({
    color: theme.color.muted,
    "@media": {
      [mediaquery.sm]: { fontSize: theme.fontSizes.sm },
    },
    borderBottom: `1px solid ${theme.color.borderStrong}`,
  }),
  // 摘要は長いものが多いので1行に切り取る。
  recordDesc: style({
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  }),
  recordCellRight: style({
    textAlign: "right",
    whiteSpace: "nowrap",
  }),
  recordTaxCell: style({
    whiteSpace: "nowrap",
  }),
  amountNegative: style({
    color: theme.color.negative,
  }),
};

export default styles;
