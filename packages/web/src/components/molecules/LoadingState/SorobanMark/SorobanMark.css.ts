import { keyframes, style } from "@vanilla-extract/css";
import { theme } from "@configs";

// 珠をはじく動き。梁へ一気に寄せ、当たりで小さく潰れて、しばらく留まってから戻る。
const flick = keyframes({
  "0%": {
    transform: "translateY(0px) scale(1, 1)",
    animationTimingFunction: theme.animation.springHard,
  },
  "12%": { transform: "translateY(-35px) scale(1.07, 0.93)" },
  "18%": { transform: "translateY(-34px) scale(1, 1)" },
  "58%": {
    transform: "translateY(-34px) scale(1, 1)",
    animationTimingFunction: theme.animation.springSoft,
  },
  "74%": { transform: "translateY(0px) scale(1, 1)" },
  "100%": { transform: "translateY(0px) scale(1, 1)" },
});

const styles = {
  root: style({
    display: "block",
    width: "176px",
    height: "auto",
  }),
  // 珠1つ分のアニメーション。ずらしはコンポーネント側の animationDelay で付ける。
  bead: style({
    transformBox: "fill-box",
    transformOrigin: "center",
    animation: `${flick} 2.6s linear infinite`,
    "@media": {
      "(prefers-reduced-motion: reduce)": {
        animation: "none",
      },
    },
  }),
};

export default styles;
