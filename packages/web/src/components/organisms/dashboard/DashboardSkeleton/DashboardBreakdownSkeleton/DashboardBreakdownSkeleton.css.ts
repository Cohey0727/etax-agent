import { keyframes, style } from "@vanilla-extract/css";
import { theme, mediaquery } from "@configs";

// スケルトンの明滅（読み込み中であることを静かに示す）。
const pulse = keyframes({
  "0%, 100%": { opacity: 1 },
  "50%": { opacity: 0.45 },
});

const styles = {
  // 内訳の2列グリッド（BreakdownPanel と同じ）。
  breakdownGrid: style({
    display: "grid",
    gridTemplateColumns: "1fr",
    gap: theme.space.md,
    "@media": {
      [mediaquery.lg]: { gridTemplateColumns: "1fr 1fr" },
    },
  }),
  // ドーナツグラフの輪。
  donut: style({
    width: "120px",
    height: "120px",
    margin: "0 auto",
    borderRadius: "50%",
    border: `16px solid ${theme.color.lineSoft}`,
    boxSizing: "border-box",
    animation: `${pulse} 1.4s ease-in-out infinite`,
  }),
};

export default styles;
