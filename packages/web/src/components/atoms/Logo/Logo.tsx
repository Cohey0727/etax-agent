import { ReactNode, useId } from "react";
import { clsx } from "clsx";
import styles from "./Logo.css";
import { LogoDefs } from "./LogoDefs";
import { LogoBeads } from "./LogoBeads";
import { LogoIconArt } from "./LogoIconArt";
import { LogoWordmark } from "./LogoWordmark";

export type LogoVariant = "mark" | "icon" | "banner";

export type LogoTone = "brand" | "reversed" | "auto";

export interface LogoProps {
  /**
   * 形: mark=珠のみ（背景なし）/ icon=角丸グラデーション背景つき / banner=横組み（アイコン＋ワードマーク）
   * @default "mark"
   */
  variant?: LogoVariant;
  /**
   * 色調: brand=ブランド色 / reversed=濃い面用（白・ラベンダー）/ auto=テーマで切替（ダークでは reversed 相当）
   * icon は背景込みのため tone の指定は珠の色調にのみ効く（常に reversed 相当）。
   * @default variant により mark="auto" / banner="brand"
   */
  tone?: LogoTone;
  /** mark / icon は一辺、banner は高さ（px）。 */
  size?: number;
  className?: string;
}


export interface GradientIds {
  brand: string;
  coneTop: string;
  coneBottom: string;
}

interface VariantSpec {
  viewBox: string;
  /** size 1px あたりの表示幅（高さ基準で拡縮する）。 */
  widthRatio: number;
  render: (ids: GradientIds, tone: LogoTone) => ReactNode;
}

const logoVariants: Record<LogoVariant, VariantSpec> = {
  mark: {
    viewBox: "0 0 1024 1024",
    widthRatio: 1,
    render: (ids, tone) => <LogoBeads tone={tone} ids={ids} />,
  },
  icon: {
    viewBox: "0 0 1024 1024",
    widthRatio: 1,
    render: (ids) => <LogoIconArt ids={ids} />,
  },
  banner: {
    viewBox: "0 0 1240 256",
    widthRatio: 1240 / 256,
    render: (ids, tone) => (
      <>
        <g transform="translate(8 8) scale(0.234375)">
          <LogoIconArt ids={ids} />
        </g>
        <LogoWordmark tone={tone} />
      </>
    ),
  },
};

const defaultTones: Record<LogoVariant, LogoTone> = {
  mark: "auto",
  icon: "reversed",
  banner: "brand",
};

/**
 * Logo — eTaxAgent のブランドマーク（atoms）。
 * 正本アセット（files/logo/）の geometry をインライン SVG で描画する。
 * 静的ファイルが要る場所（favicon・PWA・OGP 等）は public/ のアセットを使う。
 */
export const Logo = ({ variant = "mark", tone, size = 38, className }: LogoProps) => {
  const uid = useId().replace(/:/g, "");
  const ids: GradientIds = {
    brand: `logo-brand-${uid}`,
    coneTop: `logo-cone-top-${uid}`,
    coneBottom: `logo-cone-bottom-${uid}`,
  };
  const spec = logoVariants[variant];
  const resolvedTone = tone ?? defaultTones[variant];
  return (
    <svg
      role="img"
      aria-label="eTaxAgent"
      viewBox={spec.viewBox}
      width={Math.round(size * spec.widthRatio)}
      height={size}
      className={clsx(styles.root, className)}
    >
      <title>eTaxAgent</title>
      <LogoDefs ids={ids} />
      {spec.render(ids, resolvedTone)}
    </svg>
  );
};
