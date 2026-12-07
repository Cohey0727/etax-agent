import { keyframes, style } from "@vanilla-extract/css";
import { theme } from "@configs";

// そろばんの登場ポップ。
const popIn = keyframes({
  "0%": { transform: "scale(0.6)", opacity: 0 },
  "60%": { transform: "scale(1.06)", opacity: 1 },
  "100%": { transform: "scale(1)", opacity: 1 },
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
  // そろばん（SorobanMark）の受け皿。珠の動きはそろばん側が持ち、ここは登場の動きだけ。
  mark: style({
    animation: `${popIn} 0.5s ${theme.animation.spring} both`,
  }),
};

export default styles;
