import { globalStyle, keyframes, style } from "@vanilla-extract/css";
import { theme } from "@configs";

// 「追加」ドロップダウンの出現アニメーション（小さく跳ねる）。
const menuPop = keyframes({
  "0%": { opacity: 0, transform: "scale(0.94) translateY(-4px)" },
  "60%": { opacity: 1, transform: "scale(1.02) translateY(0)" },
  "100%": { opacity: 1, transform: "scale(1) translateY(0)" },
});

// 検索・フィルター行の高さ。チップの中身（controlHeight）に
// チップの上下 padding と枠線を足したもの。行内の全要素で共有する。
const FILTER_ROW_HEIGHT = `calc(${theme.component.controlHeight} + ${theme.space.xs} * 2 + 2px)`;

const styles = {
  // 件数・収入・支出・差引の統計カードの並び。
  statGrid: style({
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
    gap: theme.space.md,
  }),
  searchWrap: style({
    position: "relative",
    flex: 1,
    maxWidth: "420px",
  }),
  searchIcon: style({
    position: "absolute",
    left: "10px",
    top: "50%",
    transform: "translateY(-50%)",
    color: theme.color.muted,
    pointerEvents: "none",
    display: "flex",
  }),
  searchInput: style({
    width: "100%",
    paddingLeft: "34px",
  }),
  // フィルター追加ボタン。チップと高さを揃える。
  rowButton: style({
    height: FILTER_ROW_HEIGHT,
  }),
  // 枠なしフィルター（期間）。検索の左に、コントロールだけを並べる。
  filterBare: style({
    display: "flex",
    alignItems: "center",
    gap: theme.space.xs,
    flexWrap: "wrap",
  }),
  // 「追加」ボタンとドロップダウンの位置基準。
  addMenuWrap: style({
    position: "relative",
  }),
  // メニュー外クリックで閉じるための全面 backdrop。
  menuBackdrop: style({
    position: "fixed",
    inset: 0,
    zIndex: 30,
  }),
  addMenu: style({
    position: "absolute",
    right: 0,
    top: "calc(100% + 6px)",
    zIndex: 31,
    minWidth: "232px",
    padding: theme.space.xs,
    background: theme.color.surface,
    border: `1px solid ${theme.color.border}`,
    borderRadius: theme.borderRadius.md,
    boxShadow: theme.shadow.card,
    transformOrigin: "top right",
    animation: `${menuPop} ${theme.animation.durationBase} ${theme.animation.spring}`,
  }),
  menuItem: style({
    display: "flex",
    alignItems: "center",
    gap: "8px",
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
  // フィルター追加メニューは左寄せで開く（ヘッダーの右寄せメニューと対）。
  addMenuLeft: style({
    right: "auto",
    left: 0,
    transformOrigin: "top left",
  }),
  menuNote: style({
    display: "block",
    padding: "9px 10px",
  }),
};

// 統計カードは左から順に少しずつ遅れて弾んで現れる（Card の登場アニメーションへの遅延）。
globalStyle(`${styles.statGrid} > *:nth-child(2)`, { animationDelay: "0.05s" });
globalStyle(`${styles.statGrid} > *:nth-child(3)`, { animationDelay: "0.1s" });
globalStyle(`${styles.statGrid} > *:nth-child(4)`, { animationDelay: "0.15s" });

export default styles;
