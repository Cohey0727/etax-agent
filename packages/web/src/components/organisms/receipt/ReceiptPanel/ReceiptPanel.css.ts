import { style } from "@vanilla-extract/css";
import { theme, mediaquery } from "@configs";

const styles = {
  hiddenInput: style({
    display: "none",
  }),
  preview: style({
    maxWidth: "320px",
    width: "100%",
    borderRadius: theme.borderRadius.md,
    border: `1px solid ${theme.color.border}`,
  }),
  fieldRow: style({
    display: "grid",
    gridTemplateColumns: "1fr",
    alignItems: "center",
    gap: theme.space.sm,
    "@media": {
      [mediaquery.sm]: { gridTemplateColumns: "120px 1fr" },
    },
  }),
  // 狭い画面では登録ボタンを横幅いっぱいにして押しやすくする。
  addButton: style({
    flex: 1,
    "@media": {
      [mediaquery.sm]: { flex: "initial" },
    },
  }),
};

export default styles;
