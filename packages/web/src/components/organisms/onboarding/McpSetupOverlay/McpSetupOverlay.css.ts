import { keyframes, style } from "@vanilla-extract/css";
import { theme } from "@configs";

// 入場はフェード。スライド切り替えは紙がめくれるように、奥から
// ふわっと浮かび上がる（バウンス・スプリングは使わない）。
const fadeIn = keyframes({
  "0%": { opacity: 0 },
  "100%": { opacity: 1 },
});

// 次のページへ：左の背を軸に、紙が手前へ倒れ込むように現れる。
const pageInNext = keyframes({
  "0%": {
    opacity: 0,
    transform: "perspective(1200px) rotateY(-9deg) translateY(12px)",
    transformOrigin: "left center",
  },
  "100%": {
    opacity: 1,
    transform: "perspective(1200px) rotateY(0deg) translateY(0)",
    transformOrigin: "left center",
  },
});

// 前のページへ：右の背を軸に、紙が戻るように現れる。
const pageInPrev = keyframes({
  "0%": {
    opacity: 0,
    transform: "perspective(1200px) rotateY(9deg) translateY(12px)",
    transformOrigin: "right center",
  },
  "100%": {
    opacity: 1,
    transform: "perspective(1200px) rotateY(0deg) translateY(0)",
    transformOrigin: "right center",
  },
});

const styles = {
  // 画面全体を覆う固定レイヤー。フルモーダルとして全面に広げる。
  root: style({
    position: "fixed",
    inset: 0,
    zIndex: 90,
    animation: `${fadeIn} 0.3s ease both`,
  }),
  // 明るいバイオレットの背面。中心の淡いラベンダーから外側へ向けて
  // 彩度の高いグラデーションが広がり、ブラーで背後の画面を柔らかく沈ませる。
  backdrop: style({
    position: "absolute",
    inset: 0,
    background:
      "radial-gradient(ellipse 100% 80% at 50% 38%, rgba(196, 188, 255, 0.95), rgba(143, 132, 255, 0.75) 42%, rgba(96, 76, 255, 0.62) 74%, rgba(64, 44, 214, 0.68) 100%)",
    backdropFilter: "blur(12px) saturate(160%)",
  }),
  // グラスモーフィズムのパネル。白い半透明の面に強いブラーをかけ、
  // 中心に白い光のグラデーションを重ねて、背面のバイオレットを透かす。
  // 本文は中央のカラムに寄せ、右端はページングレールに空ける。
  panel: style({
    position: "relative",
    width: "100%",
    height: "100dvh",
    background: `radial-gradient(85% 62% at 50% 28%, rgba(255, 255, 255, 0.55), transparent 70%), linear-gradient(155deg, color-mix(in srgb, ${theme.color.surface} 62%, transparent), color-mix(in srgb, ${theme.color.surface} 42%, transparent))`,
    backdropFilter: "blur(24px) saturate(180%)",
  }),
  header: style({
    padding: `${theme.space.sm} calc(76px + ${theme.space.md}) ${theme.space.sm} ${theme.space.md}`,
    flexShrink: 0,
  }),
  body: style({
    overflowY: "auto",
    flex: "1 1 auto",
    minHeight: 0,
    width: "min(720px, 100%)",
    margin: "0 auto",
    padding: `0 calc(76px + ${theme.space.lg}) ${theme.space.lg} ${theme.space.lg}`,
  }),
  slideNext: style({
    animation: `${pageInNext} 0.55s cubic-bezier(0.22, 1, 0.36, 1) both`,
  }),
  slidePrev: style({
    animation: `${pageInPrev} 0.55s cubic-bezier(0.22, 1, 0.36, 1) both`,
  }),
  // 導入スライドは大きな文字を中央に置く。
  intro: style({
    minHeight: "100%",
    justifyContent: "center",
    textAlign: "center",
    paddingBottom: theme.space.xxl,
  }),
  introTitle: style({
    fontSize: "clamp(30px, 5vw, 48px)",
  }),
  introBody: style({
    fontSize: theme.fontSizes.xl,
    lineHeight: theme.lineHeight.snug,
    maxWidth: "560px",
  }),
  setupHead: style({
    textAlign: "center",
  }),
  startButton: style({
    height: "48px",
    padding: `0 ${theme.space.xl}`,
    borderRadius: theme.borderRadius.pill,
    fontSize: theme.fontSizes.lg,
  }),
  codeBlock: style({
    margin: 0,
    padding: theme.space.md,
    background: `color-mix(in srgb, ${theme.color.surface} 55%, transparent)`,
    border: `1px solid color-mix(in srgb, ${theme.color.border} 70%, transparent)`,
    borderRadius: 0,
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
    fontSize: theme.fontSizes.sm,
    lineHeight: theme.lineHeight.normal,
    overflowX: "auto",
    whiteSpace: "pre",
  }),
  keyInput: style({
    flex: 1,
    minWidth: 0,
  }),
  // 右端いっぱいのページングレール。本の小口のようにページを並べ、
  // 現在のページは少し引き出して示す。
  rail: style({
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    width: "76px",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: theme.space.lg,
    background: "linear-gradient(180deg, rgba(255, 255, 255, 0.34), rgba(255, 255, 255, 0.16))",
    borderLeft: "1px solid rgba(255, 255, 255, 0.45)",
  }),
  railButton: style({
    width: "40px",
    height: "40px",
    borderRadius: "50%",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    background: "rgba(255, 255, 255, 0.38)",
    border: "1px solid rgba(255, 255, 255, 0.55)",
    color: theme.color.text,
    cursor: "pointer",
    selectors: {
      "&:disabled": { opacity: 0.35, cursor: "default" },
    },
  }),
  chevronUp: style({
    display: "flex",
    transform: "rotate(180deg)",
  }),
  tabs: style({
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: theme.space.sm,
  }),
  pageTab: style({
    width: "40px",
    height: "54px",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    background: "rgba(255, 255, 255, 0.38)",
    border: "1px solid rgba(255, 255, 255, 0.55)",
    borderRadius: theme.borderRadius.sm,
    color: theme.color.textSubtle,
    fontSize: theme.fontSizes.sm,
    fontWeight: theme.fontWeight.semibold,
    cursor: "pointer",
    transition: "all 0.25s ease",
  }),
  pageTabActive: style({
    width: "46px",
    height: "62px",
    background: theme.color.surface,
    color: theme.color.accentText,
    boxShadow: theme.shadow.card,
    transform: "translateX(-6px)",
  }),
};

export default styles;
