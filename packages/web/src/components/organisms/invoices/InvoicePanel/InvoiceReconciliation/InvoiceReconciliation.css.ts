import { style } from "@vanilla-extract/css";
import { theme } from "@configs";

const styles = {
  // 登録・編集フォーム。
  formGrid: style({
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
    gap: theme.space.md,
  }),
  fieldLabel: style({
    display: "block",
    fontSize: "14px",
    color: theme.color.muted,
    marginBottom: "4px",
  }),
  checkLabel: style({
    display: "flex",
    alignItems: "center",
    gap: "6px",
    fontSize: "14px",
    whiteSpace: "nowrap",
    cursor: "pointer",
  }),
  tableWrap: style({
    width: "100%",
    overflowX: "auto",
  }),
};

export default styles;
