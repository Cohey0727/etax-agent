import { style } from "@vanilla-extract/css";
import { theme } from "@configs";

// 検索・フィルター行の高さ。チップの中身（controlHeight）に
// チップの上下 padding と枠線を足したもの。行内の全要素で共有する。
const FILTER_ROW_HEIGHT = `calc(${theme.component.controlHeight} + ${theme.space.xs} * 2 + 2px)`;

const styles = {
  // フィルター1件分のチップ。項目名＋条件入力＋削除をひとまとめにする。
  filterChip: style({
    display: "flex",
    alignItems: "center",
    gap: theme.space.xs,
    // チップ内のテキスト（項目名）は折り返さない。
    whiteSpace: "nowrap",
    flexShrink: 0,
    // 中身（Select/Input=controlHeight）に上下 padding と枠線を足した高さで固定し、
    // チップ同士・隣のボタンと高さがズレないようにする。
    height: FILTER_ROW_HEIGHT,
    padding: `${theme.space.xs} ${theme.space.sm}`,
    background: theme.color.surface,
    border: `1px solid ${theme.color.border}`,
    borderRadius: theme.borderRadius.pill,
    flexWrap: "wrap",
  }),
  chipRemove: style({
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    width: "20px",
    height: "20px",
    padding: 0,
    border: "none",
    borderRadius: theme.borderRadius.pill,
    background: "transparent",
    color: theme.color.muted,
    cursor: "pointer",
    selectors: {
      "&:hover": { background: theme.color.hover, color: theme.color.text },
    },
  }),
};

export default styles;
