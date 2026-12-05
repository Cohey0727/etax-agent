import { GradientIds } from "../Logo";

// ロゴ固有のブランドグラデーション（正本 SVG の色をそのまま保持する資産色）。
export const LogoDefs = ({ ids }: { ids: GradientIds }) => (
  <defs>
    <linearGradient id={ids.brand} x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stopColor="#18124d" />
      <stop offset="0.55" stopColor="#2a1c96" />
      <stop offset="1" stopColor="#4a3aff" />
    </linearGradient>
    <linearGradient id={ids.coneTop} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor="#6a5cff" />
      <stop offset="1" stopColor="#4a3aff" />
    </linearGradient>
    <linearGradient id={ids.coneBottom} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor="#2a1c96" />
      <stop offset="1" stopColor="#18124d" />
    </linearGradient>
  </defs>
);
