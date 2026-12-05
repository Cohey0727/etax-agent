import { style } from "@vanilla-extract/css";
import { theme } from "@configs";

const styles = {
  menuItem: style({
    width: "100%",
    padding: "9px 10px",
    border: "none",
    borderRadius: theme.borderRadius.sm,
    background: "transparent",
    color: "inherit",
    fontFamily: "inherit",
    fontSize: theme.fontSizes.base,
    textAlign: "left",
    cursor: "pointer",
    selectors: {
      "&:hover": { background: theme.color.hover },
    },
  }),
};

export default styles;
