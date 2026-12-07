import { useId } from "react";
import styles from "./SorobanMark.css";

// 桁（竿）の x 座標。左から順に珠をはじく。
const rodXs: readonly number[] = [56, 136, 216, 296];

// 珠の静止位置の y 座標（梁の下）。はじくと梁に当たる位置まで 34 動く（keyframes と対応）。
const beadRestY = 127;

/**
 * そろばんのマーク。珠はロゴと同じ菱形・上下円錐のデザインで、
 * 梁へ向けて左から順にはじかれるアニメーションを持つ。
 */
export const SorobanMark = () => {
  const uid = useId().replace(/:/g, "");
  const ids = {
    brand: `sb-brand-${uid}`,
    coneTop: `sb-cone-top-${uid}`,
    coneBottom: `sb-cone-bottom-${uid}`,
  };
  return (
    <svg viewBox="0 0 336 168" className={styles.root} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={ids.brand} x1="0" y1="0" x2="1" y2="0">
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
      <rect
        x="6"
        y="10"
        width="324"
        height="148"
        rx="18"
        fill="none"
        stroke="#2a1c96"
        strokeOpacity="0.16"
        strokeWidth="3"
      />
      {rodXs.map((x) => (
        <line
          key={x}
          x1={x}
          y1="24"
          x2={x}
          y2="144"
          stroke="#8f84ff"
          strokeOpacity="0.4"
          strokeWidth="5"
          strokeLinecap="round"
        />
      ))}
      <rect x="14" y="64" width="308" height="13" rx="6.5" fill={`url(#${ids.brand})`} />
      {rodXs.map((x, index) => (
        <g key={x} transform={`translate(${x} ${beadRestY})`}>
          <g className={styles.bead} style={{ animationDelay: `${index * 0.14}s` }}>
            <path d="M0 -16 L23 0 L-23 0 Z" fill={`url(#${ids.coneTop})`} />
            <path d="M-23 0 L23 0 L0 16 Z" fill={`url(#${ids.coneBottom})`} />
          </g>
        </g>
      ))}
    </svg>
  );
};
