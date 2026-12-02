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
    transform: "perspective(1200px) rotateY(-6deg) translateY(12px)",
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
    transform: "perspective(1200px) rotateY(6deg) translateY(12px)",
    transformOrigin: "right center",
  },
  "100%": {
    opacity: 1,
    transform: "perspective(1200px) rotateY(0deg) translateY(0)",
    transformOrigin: "right center",
  },
});

// 文字がふわっと浮かび上がるフェードイン。
const floatUp = keyframes({
  "0%": { opacity: 0, transform: "translateY(10px)" },
  "100%": { opacity: 1, transform: "translateY(0)" },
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
    background: `radial-gradient(85% 62% at 50% 28%, rgba(255, 255, 255, 0.38), transparent 70%), linear-gradient(155deg, color-mix(in srgb, ${theme.color.surface} 38%, transparent), color-mix(in srgb, ${theme.color.surface} 22%, transparent))`,
    backdropFilter: "blur(24px) saturate(180%)",
  }),
  header: style({
    padding: `${theme.space.sm} calc(76px + ${theme.space.md}) ${theme.space.sm} calc(76px + ${theme.space.md})`,
    flexShrink: 0,
  }),
  body: style({
    overflowY: "auto",
    flex: "1 1 auto",
    minHeight: 0,
    width: "min(720px, 100%)",
    margin: "0 auto",
    padding: `0 calc(76px + ${theme.space.lg}) ${theme.space.lg} calc(76px + ${theme.space.lg})`,
    display: "flex",
    flexDirection: "column",
  }),
  slideNext: style({
    flex: "1 1 auto",
    display: "flex",
    flexDirection: "column",
    animation: `${pageInNext} 0.6s cubic-bezier(0.22, 1, 0.36, 1) both`,
  }),
  slidePrev: style({
    flex: "1 1 auto",
    display: "flex",
    flexDirection: "column",
    animation: `${pageInPrev} 0.6s cubic-bezier(0.22, 1, 0.36, 1) both`,
  }),
  // 導入スライドは大きな白い文字を、左右上下の中央に置く。
  intro: style({
    flex: "1 1 auto",
    justifyContent: "center",
    textAlign: "center",
  }),
  introTitle: style({
    fontSize: "clamp(30px, 5vw, 48px)",
    color: "#ffffff",
    textShadow: "0 2px 24px rgba(34, 26, 99, 0.35)",
  }),
  introBody: style({
    fontSize: theme.fontSizes.xl,
    lineHeight: theme.lineHeight.snug,
    maxWidth: "560px",
    color: "#ffffff",
    textShadow: "0 1px 16px rgba(34, 26, 99, 0.3)",
  }),
  // グラスの上に置く補助テキスト（白系）。
  onGlass: style({
    color: "#ffffff",
  }),
  onGlassSubtle: style({
    color: "rgba(255, 255, 255, 0.82)",
  }),
  // 導入の文字は順にふわっと浮かび上がる。
  fadeItem: style({
    animation: `${floatUp} 0.7s cubic-bezier(0.22, 1, 0.36, 1) both`,
  }),
  fadeDelay1: style({
    animationDelay: "0.12s",
  }),
  fadeDelay2: style({
    animationDelay: "0.24s",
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
  // 左右両端いっぱいのページング。本の小口のように、左端が前のページ、
  // 右端が次のページで、帯全体がめくる操作を受け持つ。
  railPrev: style({
    position: "absolute",
    top: 0,
    left: 0,
    bottom: 0,
    width: "76px",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: theme.space.lg,
    background: "linear-gradient(90deg, rgba(255, 255, 255, 0.34), rgba(255, 255, 255, 0.14))",
    border: "none",
    borderRight: "1px solid rgba(255, 255, 255, 0.45)",
    color: "#ffffff",
    cursor: "pointer",
    transition: "background 0.25s ease",
    selectors: {
      "&:hover:not(:disabled)": {
        background: "linear-gradient(90deg, rgba(255, 255, 255, 0.5), rgba(255, 255, 255, 0.22))",
      },
      "&:disabled": { opacity: 0.35, cursor: "default" },
    },
  }),
  railNext: style({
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
    background: "linear-gradient(270deg, rgba(255, 255, 255, 0.34), rgba(255, 255, 255, 0.14))",
    border: "none",
    borderLeft: "1px solid rgba(255, 255, 255, 0.45)",
    color: "#ffffff",
    cursor: "pointer",
    transition: "background 0.25s ease",
    selectors: {
      "&:hover:not(:disabled)": {
        background: "linear-gradient(270deg, rgba(255, 255, 255, 0.5), rgba(255, 255, 255, 0.22))",
      },
      "&:disabled": { opacity: 0.35, cursor: "default" },
    },
  }),
  chevronPrev: style({
    display: "flex",
    transform: "rotate(90deg)",
  }),
  chevronNext: style({
    display: "flex",
    transform: "rotate(-90deg)",
  }),
};

export default styles;
