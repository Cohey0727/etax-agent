import { globalStyle, keyframes, style, styleVariants } from "@vanilla-extract/css";
import { theme } from "@configs";

// チャットの吹き出しは追加時にぽよんと弾んで現れる。
const bubbleIn = keyframes({
  "0%": { opacity: 0, transform: "translateY(8px) scale(0.92)" },
  "100%": { opacity: 1, transform: "translateY(0) scale(1)" },
});

const styles = {
  attachmentName: style({
    maxWidth: "180px",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  }),
  // 送信済みの発言に添えた添付チップ（吹き出し地の上でも読めるよう面色を変える）。
  bubbleAttachments: style({
    display: "flex",
    flexWrap: "wrap",
    gap: theme.space.xs,
    marginTop: theme.space.xs,
  }),
  bubbleAttachmentChip: style({
    display: "inline-flex",
    alignItems: "center",
    gap: theme.space.xs,
    background: theme.color.surface,
    color: theme.color.accentText,
    borderRadius: theme.borderRadius.sm,
    padding: "2px 8px",
    fontSize: theme.fontSizes.xs,
    lineHeight: 1.6,
    whiteSpace: "nowrap",
    maxWidth: "100%",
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
  // エージェント返信のマークダウン/HTML本文。要素の間隔は末尾の globalStyle で整える。
  markdown: style({
    whiteSpace: "normal",
    wordBreak: "break-word",
  }),
  // 助手の発言ブロック（吹き出し＋使ったツールの一覧）。
  assistantBlock: style({
    display: "flex",
    flexDirection: "column",
    gap: theme.space.xs,
    alignSelf: "flex-start",
    maxWidth: "85%",
  }),
  assistantBubble: style({
    maxWidth: "100%",
  }),
  // 使ったツールの一覧。発言の下にチップで並べる。
  toolList: style({
    display: "flex",
    flexWrap: "wrap",
    gap: theme.space.xs,
  }),
  toolChip: style({
    background: theme.color.accentSoft,
    color: theme.color.accentText,
    borderRadius: theme.borderRadius.sm,
    padding: "2px 8px",
    fontSize: theme.fontSizes.xs,
    lineHeight: 1.6,
    whiteSpace: "nowrap",
    flexShrink: 0,
  }),
};

const md = styles.markdown;
globalStyle(`${md} p`, { margin: 0 });

export default styles;
