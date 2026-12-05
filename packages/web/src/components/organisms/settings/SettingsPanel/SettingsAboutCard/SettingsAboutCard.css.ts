import { style } from "@vanilla-extract/css";
import { theme } from "@configs";

const styles = {
  infoRow: style({
    padding: `${theme.space.sm} 0`,
    borderBottom: `1px solid ${theme.color.lineSoft}`,
    selectors: {
      "&:last-child": { borderBottom: "none" },
    },
  }),
};

export default styles;
