import styles from "./LogoBeads.css";
import { GradientIds, LogoTone } from "../Logo";

// 珠の geometry は public/ のロゴ資産と同じ 1024 グリッド。
// 4つの珠（菱形・上下円錐）を市松 2 トーンで並べ、点で接する構成。
type ConeFill = "coneTop" | "coneBottom" | "lavender" | "accentToOnNavy";

const cones: readonly { d: string; fill: ConeFill }[] = [
  { d: "M297 208 L512 360 L82 360 Z", fill: "coneTop" },
  { d: "M82 360 L512 360 L297 512 Z", fill: "coneBottom" },
  { d: "M727 208 L942 360 L512 360 Z", fill: "lavender" },
  { d: "M512 360 L942 360 L727 512 Z", fill: "accentToOnNavy" },
  { d: "M297 512 L512 664 L82 664 Z", fill: "lavender" },
  { d: "M82 664 L512 664 L297 816 Z", fill: "accentToOnNavy" },
  { d: "M727 512 L942 664 L512 664 Z", fill: "coneTop" },
  { d: "M512 664 L942 664 L727 816 Z", fill: "coneBottom" },
];

// 円錐の塗りを tone で引く。brand / auto はグラデーション属性 + テーマ連動クラス、
// reversed は単色クラスのみ（濃い面専用でテーマに依らず固定）。
const coneProps = (
  fill: ConeFill,
  tone: LogoTone,
  ids: GradientIds,
): { fill?: string; className?: string } => {
  const table: Record<ConeFill, Record<LogoTone, { fill?: string; className?: string }>> = {
    coneTop: {
      brand: { fill: `url(#${ids.coneTop})` },
      auto: { fill: `url(#${ids.coneTop})`, className: styles.autoConeTop },
      reversed: { className: styles.fillOnNavy },
    },
    coneBottom: {
      brand: { fill: `url(#${ids.coneBottom})` },
      auto: { fill: `url(#${ids.coneBottom})`, className: styles.autoConeBottom },
      reversed: { className: styles.fillLavender },
    },
    lavender: {
      brand: { className: styles.fillLavender },
      auto: { className: styles.fillLavender },
      reversed: { className: styles.fillLavender },
    },
    accentToOnNavy: {
      brand: { className: styles.fillAccent },
      auto: { className: styles.autoAccentToOnNavy },
      reversed: { className: styles.fillOnNavy },
    },
  };
  return table[fill][tone];
};

export const LogoBeads = ({ tone, ids }: { tone: LogoTone; ids: GradientIds }) => (
  <>
    {cones.map((cone) => (
      <path key={cone.d} d={cone.d} {...coneProps(cone.fill, tone, ids)} />
    ))}
  </>
);
