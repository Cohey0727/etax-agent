import { keyframes, style } from "@vanilla-extract/css";
import { theme } from "@configs";

// ブランドアイコンの登場ポップ。
const popIn = keyframes({
  "0%": { transform: "scale(0.6)" },
  "60%": { transform: "scale(1.12)" },
  "100%": { transform: "scale(1)" },
});

// ブランドアイコンの弾み。着地のたびに小さく跳ね返る。
const bounce = keyframes({
  "0%, 100%": { transform: "translateY(0)" },
  "30%": { transform: "translateY(-10px)" },
  "55%": { transform: "translateY(0)" },
  "70%": { transform: "translateY(-4px)" },
  "85%": { transform: "translateY(0)" },
});

const base = style({
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  width: "100%",
});

const styles = {
  root: style([base, { minHeight: "240px" }]),
  fullScreen: style([base, { minHeight: "100dvh" }]),
  // ロゴ（Logo atom）の受け皿。地と角丸はロゴ側が持つので、ここは動きだけ。
  mark: style({
    animation: `${popIn} 0.5s ${theme.animation.spring} both, ${bounce} 1.6s ${theme.animation.springSoft} 0.6s infinite`,
  }),
};

export default styles;
