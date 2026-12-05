import { keyframes, style } from "@vanilla-extract/css";
import { theme } from "@configs";

// スケルトンの明滅。
const skeletonPulse = keyframes({
  "0%": { opacity: 0.5 },
  "50%": { opacity: 1 },
  "100%": { opacity: 0.5 },
});

const styles = {
  // 請求書カードの並び。
  cardGrid: style({
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
    gap: theme.space.md,
  }),
  skeleton: style({
    background: theme.color.lineSoft,
    borderRadius: theme.borderRadius.md,
    animation: `${skeletonPulse} 1.4s ease-in-out infinite`,
  }),
  skeletonTitle: style({ width: "180px", height: "28px" }),
  skeletonCard: style({ height: "120px" }),
};

export default styles;
