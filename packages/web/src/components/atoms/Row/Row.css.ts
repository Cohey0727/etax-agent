import { style, styleVariants } from "@vanilla-extract/css";
import { mediaquery, theme } from "@configs";

const styles = {
  root: style({
    display: "flex",
    flexDirection: "row",
  }),
  inline: style({
    display: "inline-flex",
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
  wrap: styleVariants({
    narrow: {
      flexWrap: "wrap",
      "@media": {
        [mediaquery.sm]: { flexWrap: "nowrap" },
      },
    },
    always: { flexWrap: "wrap" },
    never: { flexWrap: "nowrap" },
  }),
};

export default styles;
