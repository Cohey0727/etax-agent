import { keyframes, style } from "@vanilla-extract/css";
import { theme } from "@configs";

// カードの出現アニメーション（小さく跳ねる）。
const popIn = keyframes({
  "0%": { opacity: 0, transform: "scale(0.97) translateY(6px)" },
  "60%": { opacity: 1, transform: "scale(1.01) translateY(0)" },
  "100%": { opacity: 1, transform: "scale(1) translateY(0)" },
});

const styles = {
  // 請求書カードの並び。
  cardGrid: style({
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
    gap: theme.space.md,
  }),
  invoiceCard: style({
    textAlign: "left",
    width: "100%",
    cursor: "pointer",
    animation: `${popIn} 0.35s cubic-bezier(0.34, 1.56, 0.64, 1)`,
    transition: "transform 0.15s ease, box-shadow 0.15s ease",
    selectors: {
      "&:hover": { transform: "translateY(-2px)" },
    },
  }),
};

export default styles;
