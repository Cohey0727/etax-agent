import { keyframes, style, styleVariants } from "@vanilla-extract/css";
import { theme } from "@configs";

// 出現時の小さなポップ。選択中タブなど、状態が切り替わった要素に使う。
const popIn = keyframes({
  "0%": { transform: "scale(0.92)" },
  "60%": { transform: "scale(1.04)" },
  "100%": { transform: "scale(1)" },
});

// 無効理由ツールチップの受け皿。無効なボタンはホバーイベントを
// 受け取れないため、ラッパー側でホバー／フォーカスを検知する。
const tooltipWrap = style({
  position: "relative",
  display: "inline-flex",
});

const tooltip = style({
  position: "absolute",
  bottom: "calc(100% + 8px)",
  left: "50%",
  width: "max-content",
  maxWidth: "260px",
  transform: "translateX(-50%) translateY(4px) scale(0.95)",
  background: theme.color.accent,
  color: theme.color.onAccent,
  fontSize: theme.fontSizes.xs,
  fontWeight: theme.fontWeight.medium,
  lineHeight: 1.5,
  textAlign: "center",
  padding: "6px 10px",
  borderRadius: theme.borderRadius.sm,
  boxShadow: theme.shadow.cardHover,
  opacity: 0,
  pointerEvents: "none",
  transition: `opacity ${theme.animation.durationFast} ease, transform 0.25s ${theme.animation.spring}`,
  zIndex: 60,
  selectors: {
    [`${tooltipWrap}:hover &`]: {
      opacity: 1,
      transform: "translateX(-50%) translateY(0) scale(1)",
    },
    [`${tooltipWrap}:focus-within &`]: {
      opacity: 1,
      transform: "translateX(-50%) translateY(0) scale(1)",
    },
  },
});

// 色は tone の1引数だけが決める。各 tone は「基調色＋その上に置く文字色」の
// 組で定義し、塗り・縁・ホバーの色はすべて基調色から導く。部位ごとに色を
// 独立指定しないので、縁と文字で色がずれることは構造的に起こらない。
interface ToneDef {
  color: string;
  onColor: string;
  hoverColor?: string;
}

const toneDefs = {
  accent: { color: theme.color.accent, onColor: theme.color.onAccent },
  neutral: { color: theme.color.text, onColor: theme.color.surface },
  muted: { color: theme.color.muted, onColor: theme.color.surface },
  white: { color: theme.color.onNavy, onColor: theme.color.text },
  whiteSubtle: {
    color: theme.color.onNavySubtle,
    onColor: theme.color.text,
    hoverColor: theme.color.onNavy,
  },
  danger: { color: theme.color.negative, onColor: theme.color.onAccent },
} satisfies Record<string, ToneDef>;

const filledStyle = ({ color, onColor }: ToneDef) =>
  style({
    background: color,
    borderColor: color,
    color: onColor,
    fontWeight: theme.fontWeight.semibold,
    selectors: {
      "&:hover": {
        background: `color-mix(in srgb, ${color} 86%, #000000)`,
        borderColor: `color-mix(in srgb, ${color} 86%, #000000)`,
        boxShadow: theme.shadow.button,
        transform: "translateY(-1px) scale(1.03)",
      },
    },
  });

const outlineStyle = ({ color }: ToneDef) =>
  style({
    background: "transparent",
    borderColor: `color-mix(in srgb, ${color} 32%, transparent)`,
    color,
    selectors: {
      "&:hover": {
        borderColor: `color-mix(in srgb, ${color} 55%, transparent)`,
        background: `color-mix(in srgb, ${color} 7%, transparent)`,
        transform: "scale(1.03)",
      },
    },
  });

const plainStyle = ({ color, hoverColor }: ToneDef) =>
  style({
    background: "transparent",
    borderColor: "transparent",
    color,
    selectors: {
      "&:hover": {
        background: `color-mix(in srgb, ${color} 10%, transparent)`,
        color: hoverColor ?? color,
        transform: "scale(1.03)",
      },
    },
  });

const buildTone = (def: ToneDef) => ({
  filled: filledStyle(def),
  outline: outlineStyle(def),
  plain: plainStyle(def),
});

const styles = {
  tooltipWrap,
  tooltip,
  base: style({
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "8px",
    // ボタンのテキストは絶対に折り返さない（狭幅で縦折れさせない）。
    whiteSpace: "nowrap",
    flexShrink: 0,
    // 高さは Input・Select と共通の controlHeight に固定する（サイズ違いは横 padding と文字サイズだけ）。
    height: theme.component.controlHeight,
    borderRadius: theme.borderRadius.sm,
    border: "1px solid transparent",
    cursor: "pointer",
    fontFamily: "inherit",
    transition: `background-color ${theme.animation.durationFast} ease, color ${theme.animation.durationFast} ease, border-color ${theme.animation.durationFast} ease, box-shadow 0.25s ${theme.animation.springSoft}, transform ${theme.animation.durationBase} ${theme.animation.spring}`,
    selectors: {
      "&:active": { transform: "scale(0.93)" },
      "&:disabled": { opacity: 0.5, cursor: "default", transform: "none" },
    },
  }),
  tone: {
    accent: buildTone(toneDefs.accent),
    neutral: buildTone(toneDefs.neutral),
    muted: buildTone(toneDefs.muted),
    white: buildTone(toneDefs.white),
    whiteSubtle: buildTone(toneDefs.whiteSubtle),
    danger: buildTone(toneDefs.danger),
  },
  size: styleVariants({
    sm: { padding: "0 14px", fontSize: theme.fontSizes.sm },
    md: {
      padding: `0 ${theme.component.controlPaddingX}`,
      fontSize: theme.fontSizes.base,
    },
  }),
  pill: style({
    borderRadius: theme.borderRadius.pill,
  }),
  // 幅いっぱいに広げ、アイコンとラベルを左寄せで並べる（サイドバーのナビ用）。
  block: style({
    display: "flex",
    width: "100%",
    justifyContent: "flex-start",
    gap: "10px",
    textAlign: "left",
    selectors: {
      "&:hover": { transform: "translateX(3px)" },
      "&:active": { transform: "translateX(3px) scale(0.97)" },
    },
  }),
  // 選択中になった瞬間のポップ（タブとナビの選択中表示に使う）。
  pop: style({
    animation: `${popIn} 0.35s ${theme.animation.spring} both`,
  }),
};

export default styles;
