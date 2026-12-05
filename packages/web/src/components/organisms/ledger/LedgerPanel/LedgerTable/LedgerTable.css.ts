import { globalStyle, style } from "@vanilla-extract/css";
import { theme, mediaquery } from "@configs";

const styles = {
  actionsHeader: style({
    position: "static",
    right: 0,
    background: theme.color.surface,
    boxShadow: "none",
    zIndex: 1,
    "@media": {
      [mediaquery.sm]: {
        position: "sticky",
        boxShadow: "-10px 0 14px -10px rgba(34, 26, 99, 0.35)",
      },
    },
  }),
  // 表の受け皿。背景は白（カードと同じ面の色）にし、幅が足りないときは
  // この中で横スクロールさせる。サイドバーやエージェントパネルを開いて
  // 主領域が狭くなっても、列が外へはみ出さないようにする。
  tableWrap: style({
    width: "100%",
    overflowX: "auto",
    background: theme.color.surface,
    border: `1px solid ${theme.color.border}`,
    borderRadius: theme.borderRadius.lg,
    boxShadow: theme.shadow.card,
  }),
};

// 帳簿テーブルはセルの余白も詰める（全カラムが収まるように）。
// Table atom 側の指定（クラス+要素）より詳細度を上げて確実に効かせる。
globalStyle(`${styles.tableWrap} table th, ${styles.tableWrap} table td`, {
  padding: "4px 3px",
  verticalAlign: "middle",
});

export default styles;
