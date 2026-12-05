import { keyframes, style } from "@vanilla-extract/css";
import { theme } from "@configs";

// カードや詳細の出現アニメーション（小さく跳ねる）。
const popIn = keyframes({
  "0%": { opacity: 0, transform: "scale(0.97) translateY(6px)" },
  "60%": { opacity: 1, transform: "scale(1.01) translateY(0)" },
  "100%": { opacity: 1, transform: "scale(1) translateY(0)" },
});

const styles = {
  // 資産カードの並び。
  assetGrid: style({
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
    gap: theme.space.md,
  }),
  assetCard: style({
    textAlign: "left",
    width: "100%",
    cursor: "pointer",
    animation: `${popIn} 0.35s cubic-bezier(0.34, 1.56, 0.64, 1)`,
    transition: "transform 0.15s ease, box-shadow 0.15s ease",
    selectors: {
      "&:hover": { transform: "translateY(-2px)" },
    },
  }),
  assetCardSelected: style({
    outline: `2px solid ${theme.color.accent}`,
    outlineOffset: "-2px",
  }),
  thumb: style({
    width: "64px",
    height: "64px",
    borderRadius: theme.borderRadius.md,
    objectFit: "cover",
    background: theme.color.accentSoft,
    flexShrink: 0,
  }),
  thumbPlaceholder: style({
    width: "64px",
    height: "64px",
    borderRadius: theme.borderRadius.md,
    background: theme.color.accentSoft,
    color: theme.color.accent,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  }),
  // 償却プログレス（カード内）。
  miniProgressTrack: style({
    width: "100%",
    height: "6px",
    borderRadius: theme.borderRadius.pill,
    background: theme.color.lineSoft,
    overflow: "hidden",
  }),
  miniProgressFill: style({
    height: "100%",
    borderRadius: theme.borderRadius.pill,
    background: theme.color.accent,
    transition: "width 0.6s cubic-bezier(0.34, 1.56, 0.64, 1)",
  }),
};

export default styles;
