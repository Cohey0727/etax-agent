import { globalStyle, keyframes, style } from "@vanilla-extract/css";
import { mediaquery, theme } from "@configs";

// 画面切替時はバネでふわりと浮き上がる（少し行き過ぎて戻る）。
const springRise = keyframes({
  "0%": { opacity: 0, transform: "translateY(16px) scale(0.995)" },
  "100%": { opacity: 1, transform: "translateY(0) scale(1)" },
});

// 左右パネルの幅アニメーション（VS Code のサイドバー開閉と同じ考え方）。
const panelTransition = `width ${theme.animation.durationSlow} ${theme.animation.springSoft}`;

const styles = {
  // アプリシェル: 画面全体を 100dvh に固定し、スクロールは main だけが担う。
  // サイドバー/パネルは sticky に頼らず、シェルの高さいっぱいに伸びて自前で
  // スクロールする（overflow: hidden な祖先があると sticky は効かないため）。
  root: style({
    height: "100dvh",
    overflow: "hidden",
  }),
  shell: style({
    flex: 1,
    minHeight: 0,
    flexDirection: "column",
    "@media": {
      [mediaquery.lg]: { flexDirection: "row" },
    },
  }),
  // 左サイドバー。狭い画面ではレイアウトを占有せず、左からせり出すドロワーにする。
  // 広い画面ではレイアウトを占有し、幅で開閉する（内側は固定幅で潰れない）。
  // alignSelf: stretch で行の高さいっぱいに伸ばす。
  sidebar: style({
    position: "fixed",
    top: 0,
    left: 0,
    bottom: 0,
    width: theme.component.sidebarWidth,
    zIndex: 50,
    flexShrink: 0,
    alignSelf: "stretch",
    overflow: "hidden",
    transform: "translateX(0)",
    transition: `transform ${theme.animation.durationSlow} ${theme.animation.springSoft}`,
    boxShadow: theme.shadow.cardHover,
    "@media": {
      [mediaquery.lg]: {
        position: "static",
        zIndex: "auto",
        transform: "none",
        transition: panelTransition,
        boxShadow: "none",
      },
    },
  }),
  // 狭い画面ではレールは出さず、ドロワーごと画面外へ退ける。
  // 広い画面では完全には隠さず、アイコンだけの細いレールにする。
  sidebarClosed: style({
    transform: "translateX(-105%)",
    "@media": {
      [mediaquery.lg]: {
        width: theme.component.sidebarRailWidth,
        transform: "none",
      },
    },
  }),
  // ドロワーを開いたときの背面。タップで閉じる。狭い画面でのみ描画される。
  backdrop: style({
    position: "fixed",
    inset: 0,
    background: "rgba(23, 20, 54, 0.45)",
    zIndex: 40,
  }),
  // 本体はここだけがスクロールする。
  main: style({
    flex: 1,
    minWidth: 0,
    minHeight: 0,
    alignSelf: "stretch",
    overflowY: "auto",
    width: "100%",
    padding: `${theme.space.md} ${theme.space.md} ${theme.space.xl}`,
    "@media": {
      [mediaquery.lg]: {
        width: "auto",
        padding: `${theme.space.lg} ${theme.space.xl} ${theme.space.xxl}`,
      },
    },
  }),
  mainInner: style({
    maxWidth: theme.component.contentMaxWidth,
    margin: "0 auto",
  }),
  view: style({
    animation: `${springRise} 0.5s ${theme.animation.springSoft} both`,
  }),
  // 右のエージェントパネル。狭い画面では右からせり出すフルドロワーにする
  // （サイドバーと同じ）。広い画面ではドロワーではなくレイアウトを占有し、
  // メイン画面と同時に操作できる。閉じている間もマウントしたままにして会話状態を保つ。
  agentPanel: style({
    position: "fixed",
    top: 0,
    right: 0,
    bottom: 0,
    width: "min(420px, 100vw)",
    zIndex: 50,
    flexShrink: 0,
    alignSelf: "stretch",
    overflow: "hidden",
    transform: "translateX(105%)",
    transition: `transform ${theme.animation.durationSlow} ${theme.animation.springSoft}`,
    boxShadow: theme.shadow.cardHover,
    "@media": {
      [mediaquery.lg]: {
        position: "static",
        width: "0px",
        zIndex: "auto",
        transform: "none",
        transition: panelTransition,
        boxShadow: "none",
      },
    },
  }),
  agentPanelOpen: style({
    transform: "translateX(0)",
    "@media": {
      [mediaquery.lg]: { width: theme.component.agentPanelWidth },
    },
  }),
  panelInner: style({
    width: "100%",
    height: "100%",
    padding: theme.space.md,
    background: theme.color.surface,
    borderLeft: `1px solid ${theme.color.border}`,
    boxSizing: "border-box",
    "@media": {
      [mediaquery.lg]: { width: theme.component.agentPanelWidth },
    },
  }),
  // パネル本体はスクロールさせず、会話ログ側がスクロールして入力欄が下端に残る。
  panelBody: style({
    flex: 1,
    minHeight: 0,
  }),
  // 画面下部の細いアクションバー（VS Code のステータスバー相当）。
  // fixed ではなくシェルの一部として置く（root が 100dvh のため最下部に残る）。
  // 左右パネルの開閉トグルを置く。
  // viewport-fit=cover のため、ノッチ付き端末ではホームインジケータに
  // 被らないようセーフエリア分だけ高さを足す（値は端末側で決まる）。
  actionBar: style({
    flexShrink: 0,
    height: `calc(${theme.component.actionBarHeight} + env(safe-area-inset-bottom))`,
    boxSizing: "border-box",
    background: theme.color.surface,
    borderTop: `1px solid ${theme.color.border}`,
    padding: `0 ${theme.space.md}`,
    paddingBottom: "env(safe-area-inset-bottom)",
  }),
  barInner: style({
    height: "100%",
  }),
};

// ネイティブシェル内ではシェル側がセーフエリアを確保し WebView をその内側に
// 置くため、アクションバーへのセーフエリア加算は行わない（二重に効いて
// バーが太くなる）。ブラウザでは viewport-fit=cover 前提で加算を維持する。
globalStyle(`:root[data-etax-native="true"] ${styles.actionBar}`, {
  height: theme.component.actionBarHeight,
  paddingBottom: 0,
});

export default styles;
