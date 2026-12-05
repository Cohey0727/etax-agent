import { style, styleVariants } from "@vanilla-extract/css";
import { mediaquery, theme } from "@configs";

const styles = {
  root: style({
    display: "flex",
    flexDirection: "row",
    // 狭い画面では横並びを維持せず折り返す（潰れ・はみ出し防止）。
    flexWrap: "wrap",
    "@media": {
      [mediaquery.sm]: { flexWrap: "nowrap" },
    },
  }),
  gap: styleVariants({
    none: { gap: 0 },
    xs: { gap: theme.space.xs },
    sm: { gap: theme.space.sm },
    md: { gap: theme.space.md },
    lg: { gap: theme.space.lg },
  }),
  align: styleVariants({
    start: { alignItems: "flex-start" },
    center: { alignItems: "center" },
    end: { alignItems: "flex-end" },
    stretch: { alignItems: "stretch" },
  }),
  justify: styleVariants({
    start: { justifyContent: "flex-start" },
    center: { justifyContent: "center" },
    end: { justifyContent: "flex-end" },
    spaceBetween: { justifyContent: "space-between" },
  }),
  // 広い画面でも折り返す。root の広い画面用の指定（nowrap）より後に置いて優先させる。
  wrap: style({
    flexWrap: "wrap",
    "@media": {
      [mediaquery.sm]: { flexWrap: "wrap" },
    },
  }),
};

export default styles;
