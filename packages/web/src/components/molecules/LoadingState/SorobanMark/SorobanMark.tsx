import { useId } from "react";
import styles from "./SorobanMark.css";

// 桁の x 座標。左から順に珠をはじく。珠どうしが接する間隔で並べる。
const beadXs: readonly number[] = [48, 128, 208, 288];

// 珠の静止位置の y 座標。はじくと 34 上がる（keyframes と対応）。
const beadRestY = 76;

// 珠の形はロゴの珠そのもの（菱形・上下円錐、半幅 215 : 半高 152 の比率を半幅 40 に縮小）。
// 塗りもロゴの市松に倣い、グラデーションの珠と単色（ラベンダー／アクセント）の珠を交互に並べる。
const beadTopPath = "M0 -28.28 L40 0 L-40 0 Z";
const beadBottomPath = "M-40 0 L40 0 L0 28.28 Z";
const lavender = "#8f84ff";
const accent = "#4a3aff";

/**
 * そろばんのマーク。ロゴと同じデザインの珠が、左から順に上へはじかれるアニメーションを持つ。
 */
export const SorobanMark = () => {
  const uid = useId().replace(/:/g, "");
  const ids = {
    coneTop: `sb-cone-top-${uid}`,
    coneBottom: `sb-cone-bottom-${uid}`,
  };
  return (
    <svg viewBox="0 0 336 120" className={styles.root} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={ids.coneTop} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6a5cff" />
          <stop offset="1" stopColor="#4a3aff" />
        </linearGradient>
        <linearGradient id={ids.coneBottom} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2a1c96" />
          <stop offset="1" stopColor="#18124d" />
        </linearGradient>
      </defs>
      {beadXs.map((x, index) => {
        const gradientBead = index % 2 === 0;
        return (
          <g key={x} transform={`translate(${x} ${beadRestY})`}>
            <g className={styles.bead} style={{ animationDelay: `${index * 0.14}s` }}>
              <path d={beadTopPath} fill={gradientBead ? `url(#${ids.coneTop})` : lavender} />
              <path d={beadBottomPath} fill={gradientBead ? `url(#${ids.coneBottom})` : accent} />
            </g>
          </g>
        );
      })}
    </svg>
  );
};
