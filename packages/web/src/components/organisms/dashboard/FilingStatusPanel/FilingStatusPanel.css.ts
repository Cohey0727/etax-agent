import { style } from "@vanilla-extract/css";
import { theme } from "@configs";

const styles = {
  // 独立した項目1件分の行。順序は表さず、状態だけを示す。
  // 項目名＋チップと状態テキストを縦に積み、狭幅でも潰さず最初から全て見えるようにする。
  statusRow: style({
    minHeight: "24px",
  }),
  // 項目名＋状態チップ。
  itemLabel: style({
    fontWeight: theme.fontWeight.semibold,
    flexShrink: 0,
    whiteSpace: "nowrap",
  }),
};

export default styles;
