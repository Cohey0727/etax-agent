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
  // 明細行の入力グリッド（品目・数量・単位・単価・税率・軽減・金額・削除）。
  lineGrid: style({
    display: "grid",
    gridTemplateColumns: "minmax(140px, 2fr) 70px 56px 100px 96px 64px 96px 36px",
    gap: theme.space.sm,
    alignItems: "end",
  }),
  lineAmount: style({
    textAlign: "right",
    fontSize: "14px",
    paddingBottom: "8px",
    whiteSpace: "nowrap",
  }),
};

export default styles;
