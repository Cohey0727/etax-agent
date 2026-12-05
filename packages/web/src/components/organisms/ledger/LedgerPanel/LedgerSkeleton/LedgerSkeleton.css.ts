import { globalStyle, keyframes, style } from "@vanilla-extract/css";
import { theme } from "@configs";

// スケルトンの明滅。
const skeletonPulse = keyframes({
  "0%": { opacity: 0.5 },
  "50%": { opacity: 1 },
  "100%": { opacity: 0.5 },
});

const styles = {
  // 件数・収入・支出・差引の統計カードの並び。
  statGrid: style({
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
    gap: theme.space.md,
  }),
  // 読み込み中スケルトンの土台。
  skeleton: style({
    background: theme.color.lineSoft,
    borderRadius: theme.borderRadius.sm,
    animation: `${skeletonPulse} 1.4s ease-in-out infinite`,
  }),
  skeletonTitle: style({
    width: "180px",
    height: "24px",
  }),
  skeletonButton: style({
    width: "120px",
    height: "32px",
  }),
  skeletonLabel: style({
    width: "55%",
    height: "12px",
  }),
  skeletonValue: style({
    width: "80%",
    height: "24px",
  }),
  skeletonSearch: style({
    width: "420px",
    maxWidth: "100%",
    height: "36px",
  }),
  skeletonRow: style({
    height: "20px",
  }),
};

// 統計カードは左から順に少しずつ遅れて弾んで現れる（Card の登場アニメーションへの遅延）。
globalStyle(`${styles.statGrid} > *:nth-child(2)`, { animationDelay: "0.05s" });
globalStyle(`${styles.statGrid} > *:nth-child(3)`, { animationDelay: "0.1s" });
globalStyle(`${styles.statGrid} > *:nth-child(4)`, { animationDelay: "0.15s" });

export default styles;
