import { style } from "@vanilla-extract/css";
import { theme } from "@configs";

const styles = {
  recordRow: style({
    padding: `${theme.space.sm} 0`,
    borderBottom: `1px solid ${theme.color.lineSoft}`,
    selectors: {
      "&:last-child": { borderBottom: "none" },
    },
  }),
  recordMain: style({
    minWidth: 0,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  }),
  recordSide: style({
    flexShrink: 0,
  }),
  mono: style({
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
    fontSize: theme.fontSizes.xs,
  }),
};

export default styles;
