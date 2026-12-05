import { keyframes, style } from "@vanilla-extract/css";
import { theme } from "@configs";

// スケルトンの明滅。
const skeletonPulse = keyframes({
  "0%": { opacity: 0.5 },
  "50%": { opacity: 1 },
  "100%": { opacity: 0.5 },
});

const styles = {
  // サマリ帯（件数・取得価額・償却費・期末簿価）の並び。
  statGrid: style({
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
    gap: theme.space.md,
  }),
  // 資産カードの並び。
  assetGrid: style({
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
  skeletonValue: style({ width: "70%", height: "24px" }),
  skeletonLabel: style({ width: "45%", height: "14px" }),
  skeletonCard: style({ height: "132px" }),
};

export default styles;
