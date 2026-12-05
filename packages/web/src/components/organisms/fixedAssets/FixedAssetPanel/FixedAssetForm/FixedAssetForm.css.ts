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
    fontSize: "13px",
    color: theme.color.muted,
    marginBottom: "4px",
  }),
  // 耐用年数フィールド：セレクト（または数値入力）と「選択肢にない」チェックを1行に収める。
  lifeInput: style({
    flex: "1 1 auto",
    minWidth: 0,
  }),
  lifeCustomToggle: style({
    flex: "0 0 auto",
    display: "flex",
    alignItems: "center",
    gap: "6px",
    fontSize: "13px",
    color: theme.color.muted,
    whiteSpace: "nowrap",
    cursor: "pointer",
  }),
};

export default styles;
