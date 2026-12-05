import { style } from "@vanilla-extract/css";
import { theme } from "@configs";

const styles = {
  tableWrap: style({
    width: "100%",
    overflowX: "auto",
  }),
  scheduleRowCurrent: style({
    background: theme.color.accentSoft,
    fontWeight: 600,
  }),
  // 登録・編集フォーム。
  formGrid: style({
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
    gap: theme.space.md,
  }),
};

export default styles;
