import { keyframes, style } from "@vanilla-extract/css";
import { theme, mediaquery } from "@configs";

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
    overflowY: "auto",
    background: `radial-gradient(85% 62% at 50% 28%, rgba(255, 255, 255, 0.38), transparent 70%), linear-gradient(155deg, color-mix(in srgb, ${theme.color.surface} 38%, transparent), color-mix(in srgb, ${theme.color.surface} 22%, transparent))`,
    backdropFilter: "blur(24px) saturate(180%)",
  }),
  // スクロールは画面（パネル）全体で受け持つ。本文側にスクロール領域は作らない。
  // 広い画面では左右のページングレールの分だけ内側に空ける。狭い画面では
  // レールを下部のボタンに変えるため、余白は通常の画面余白まで詰め、
  // 本文の幅を画面いっぱいに使う。
  body: style({
    flex: "1 0 auto",
    width: "min(720px, 100%)",
    margin: "0 auto",
    padding: `${theme.space.lg} ${theme.space.md} 104px ${theme.space.md}`,
    display: "flex",
    flexDirection: "column",
    "@media": {
      [mediaquery.sm]: { padding: `${theme.space.lg} calc(76px + ${theme.space.lg}) ${theme.space.lg} calc(76px + ${theme.space.lg})` },
    },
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
  // 導入の文字は順に、ゆっくりふわっと浮かび上がる。
  fadeItem: style({
    animation: `${floatUp} 1.6s cubic-bezier(0.22, 1, 0.36, 1) both`,
  }),
  fadeDelay1: style({
    animationDelay: "0.35s",
  }),
  fadeDelay2: style({
    animationDelay: "0.7s",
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
    padding: `${theme.space.md} 48px ${theme.space.md} ${theme.space.md}`,
    background: "rgba(24, 18, 77, 0.55)",
    border: "1px solid rgba(255, 255, 255, 0.28)",
    color: "#f4f2ff",
    borderRadius: 0,
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
    fontSize: theme.fontSizes.base,
    lineHeight: theme.lineHeight.normal,
    overflowX: "auto",
    whiteSpace: "pre",
  }),
  // プロンプトエリア。コピーは右上のアイコンボタンで受け持つ。
  promptWrap: style({
    position: "relative",
  }),
  // アイコンだけのコピーボタン（素の button に当てる見た目）。
  copyIconButton: style({
    position: "absolute",
    top: theme.space.sm,
    right: theme.space.sm,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: "6px",
    background: "transparent",
    border: "none",
    color: "#f4f2ff",
    cursor: "pointer",
  }),
  // キー／エンドポイントの入力枠。コピーアイコンは枠内の右端に置く。
  fieldWrap: style({
    position: "relative",
  }),
  keyInput: style({
    width: "100%",
    paddingRight: "44px",
    fontSize: theme.fontSizes.base,
  }),
  // 項目ラベル（お使いのAI／APIキー等）。本文サイズで太字にし、小さな
  // 補助ラベルにはしない。
  fieldLabel: style({
    fontWeight: theme.fontWeight.semibold,
    color: "#ffffff",
  }),
  // AI 選択のセレクト。入力欄とそろえて本文サイズにする。
  selectField: style({
    fontSize: theme.fontSizes.base,
  }),
  // コピー完了などの通知。押した場所によらず、画面下部の中央に浮かせて出す。
  toast: style({
    position: "absolute",
    left: "50%",
    bottom: "88px",
    transform: "translateX(-50%)",
    padding: "10px 20px",
    background: "rgba(24, 18, 77, 0.88)",
    color: "#ffffff",
    fontSize: theme.fontSizes.base,
    whiteSpace: "nowrap",
    borderRadius: theme.borderRadius.pill,
    boxShadow: "0 8px 24px rgba(24, 18, 77, 0.35)",
    pointerEvents: "none",
    animation: `${fadeIn} 0.25s ease both`,
    zIndex: 1,
    "@media": {
      // 狭い画面では下部のページングボタンと重ならないよう上に置き、広い画面では下端近くに置く。
      [mediaquery.sm]: { bottom: "28px" },
    },
  }),
  fieldCopyButton: style({
    position: "absolute",
    top: "50%",
    right: "6px",
    transform: "translateY(-50%)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: "6px",
    background: "transparent",
    border: "none",
    color: theme.color.muted,
    cursor: "pointer",
    selectors: {
      "&:hover": { color: theme.color.text },
    },
  }),
  // 左右両端いっぱいのページング。本の小口のように、左端が前のページ、
  // 右端が次のページで、帯全体がめくる操作を受け持つ。狭い画面では帯を
  // やめ、下部の左右に置く丸ボタンにする（本文の幅を奪わないため）。
  railPrev: style({
    position: "absolute",
    top: "auto",
    left: theme.space.md,
    bottom: "24px",
    width: "48px",
    height: "48px",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: theme.space.lg,
    borderRadius: theme.borderRadius.pill,
    background: "rgba(24, 18, 77, 0.38)",
    border: "1px solid rgba(255, 255, 255, 0.35)",
    backdropFilter: "blur(8px)",
    color: "#ffffff",
    cursor: "pointer",
    transition: "background 0.25s ease",
    selectors: {
      "&:disabled": { opacity: 0.35, cursor: "default" },
    },
    "@media": {
      [mediaquery.sm]: {
        top: 0,
        left: 0,
        bottom: 0,
        width: "76px",
        height: "auto",
        borderRadius: 0,
        background: "transparent",
        border: "none",
        backdropFilter: "none",
      },
    },
  }),
  railNext: style({
    position: "absolute",
    top: "auto",
    right: theme.space.md,
    bottom: "24px",
    width: "48px",
    height: "48px",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: theme.space.lg,
    borderRadius: theme.borderRadius.pill,
    background: "rgba(24, 18, 77, 0.38)",
    border: "1px solid rgba(255, 255, 255, 0.35)",
    backdropFilter: "blur(8px)",
    color: "#ffffff",
    cursor: "pointer",
    transition: "background 0.25s ease",
    selectors: {
      "&:disabled": { opacity: 0.35, cursor: "default" },
    },
    "@media": {
      [mediaquery.sm]: {
        top: 0,
        right: 0,
        bottom: 0,
        width: "76px",
        height: "auto",
        borderRadius: 0,
        background: "transparent",
        border: "none",
        backdropFilter: "none",
      },
    },
  }),
  // 現在のページ位置を示すドット。狭い画面でのみ、下部中央に出す。
  pageDots: style({
    display: "flex",
    position: "absolute",
    left: "50%",
    bottom: "44px",
    transform: "translateX(-50%)",
    alignItems: "center",
    gap: theme.space.sm,
  }),
  pageDot: style({
    width: "7px",
    height: "7px",
    borderRadius: theme.borderRadius.pill,
    background: "rgba(255, 255, 255, 0.45)",
  }),
  pageDotActive: style({
    width: "20px",
    height: "7px",
    borderRadius: theme.borderRadius.pill,
    background: "#ffffff",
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
