import { GradientIds } from "../Logo";
import { LogoBeads } from "../LogoBeads";

// アイコン（角丸背景 + 76% に収めた珠）。正本 icon.svg と同じ構成。
export const LogoIconArt = ({ ids }: { ids: GradientIds }) => (
  <>
    <rect x="64" y="64" width="896" height="896" rx="208" fill={`url(#${ids.brand})`} />
    <g transform="translate(512 512) scale(0.76) translate(-512 -512)">
      <LogoBeads tone="reversed" ids={ids} />
    </g>
  </>
);
