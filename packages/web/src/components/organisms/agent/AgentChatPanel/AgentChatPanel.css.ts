import { keyframes, style, styleVariants } from "@vanilla-extract/css";
import { theme } from "@configs";

// チャットの吹き出しは追加時にぽよんと弾んで現れる。
const bubbleIn = keyframes({
  "0%": { opacity: 0, transform: "translateY(8px) scale(0.92)" },
  "100%": { opacity: 1, transform: "translateY(0) scale(1)" },
});

const styles = {
  // パネル全体。枠（Card）は付けず、会話が伸びて入力欄が一番下に残る縦フレックス。
  root: style({
    position: "relative",
    flex: "1 1 auto",
    minHeight: 0,
  }),
  // ファイルをドラッグしている間の受け口表示。操作は背後へ通さない。
  dropOverlay: style({
    position: "absolute",
    inset: 0,
    zIndex: 5,
    background: theme.color.accentSoft,
    border: `2px dashed ${theme.color.accent}`,
    borderRadius: theme.borderRadius.md,
    pointerEvents: "none",
    animation: `${bubbleIn} 0.25s ${theme.animation.spring} both`,
  }),
  hiddenFileInput: style({
    display: "none",
  }),
  // 会話ログだけがスクロールする。
  chatLog: style({
    display: "flex",
    flexDirection: "column",
    gap: theme.space.sm,
    flex: "1 1 auto",
    minHeight: 0,
    overflowY: "auto",
    paddingRight: theme.space.xs,
  }),
  bubble: style({
    padding: "10px 14px",
    borderRadius: theme.borderRadius.md,
    whiteSpace: "pre-wrap",
    maxWidth: "85%",
    animation: `${bubbleIn} 0.4s ${theme.animation.spring} both`,
  }),
  role: styleVariants({
    user: {
      background: theme.color.accentSoft,
      borderBottomRightRadius: "4px",
      alignSelf: "flex-end",
    },
    assistant: {
      background: theme.color.surface,
      border: `1px solid ${theme.color.lineSoft}`,
      borderBottomLeftRadius: "4px",
      boxShadow: theme.shadow.card,
      alignSelf: "flex-start",
    },
  }),
  // 入力欄はパネルの一番下に固定（縮まない）。
  inputRow: style({
    flexShrink: 0,
  }),
  inputFlex: style({
    flex: 1,
  }),
  // 履歴一覧の1行。幅いっぱいに広げて左寄せにする。
  sessionItem: style({
    width: "100%",
    justifyContent: "flex-start",
    textAlign: "left",
    height: "auto",
    padding: `${theme.space.sm} ${theme.space.md}`,
  }),
};

export default styles;
