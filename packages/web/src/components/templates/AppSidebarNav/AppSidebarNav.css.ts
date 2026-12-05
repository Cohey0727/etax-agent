import { keyframes, style } from "@vanilla-extract/css";
import { theme } from "@configs";

// ブランドマークの登場ポップ。
const popIn = keyframes({
  "0%": { transform: "scale(0.6)" },
  "60%": { transform: "scale(1.12)" },
  "100%": { transform: "scale(1)" },
});

// ブランドマークのゆるやかな上下動。
const bob = keyframes({
  "0%, 100%": { transform: "translateY(0)" },
  "50%": { transform: "translateY(-2.5px)" },
});

const styles = {
  // レール内側。ブランドマークとナビのアイコンボタンだけを縦に並べる。
  // サイドバーは LP のヒーローと同じ濃紺グラデーションを地にする。
  railInner: style({
    width: theme.component.sidebarRailWidth,
    height: "100%",
    overflowY: "auto",
    padding: `${theme.space.lg} 0`,
    background: `linear-gradient(180deg, ${theme.color.navy} 0%, ${theme.color.navyDeep} 100%)`,
    boxSizing: "border-box",
  }),
  sidebarInner: style({
    width: theme.component.sidebarWidth,
    height: "100%",
    overflowY: "auto",
    padding: `${theme.space.lg} ${theme.space.md}`,
    background: `linear-gradient(180deg, ${theme.color.navy} 0%, ${theme.color.navyDeep} 100%)`,
    boxSizing: "border-box",
  }),
  // ロゴ（Logo atom）の受け皿。地と角丸はロゴ側が持つので、ここは登場・浮遊の動きだけ。
  brandMark: style({
    flexShrink: 0,
    animation: `${popIn} 0.5s ${theme.animation.spring} both, ${bob} 3.2s ease-in-out 0.7s infinite`,
  }),
  yearSelect: style({
    width: "100%",
  }),
  // 濃紺地の上に置くテキストの色（ブランド・データパネル用）。
  brandTitle: style({ color: theme.color.onNavy }),
  brandCaption: style({ color: theme.color.onNavySubtle }),
  spacer: style({ flex: 1 }),
  // 画面にぶら下がる子項目（ネスト）の受け皿。左の罫線と字下げで階層を出す。
  navChildren: style({
    marginLeft: theme.space.md,
    paddingLeft: theme.space.sm,
    borderLeft: `1px solid ${theme.color.navySoft}`,
  }),
  dataPanel: style({
    background: theme.color.navySoft,
    borderRadius: theme.borderRadius.md,
    padding: `${theme.space.sm} ${theme.space.md}`,
  }),
  dataLabel: style({ color: theme.color.lavender }),
  dataText: style({ color: theme.color.onNavy }),
};

export default styles;
