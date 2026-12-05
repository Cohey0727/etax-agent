import { style } from "@vanilla-extract/css";
import { theme } from "@configs";

const styles = {
  // 送信前の添付チップの並び。
  attachmentList: style({
    display: "flex",
    flexWrap: "wrap",
    gap: theme.space.xs,
    flexShrink: 0,
  }),
  // 色・文字は共通 Badge が持ち、ここはアイコン・名前・外すボタンと並べる配置と
  // チャット用の角丸（sm）だけを持つ。
  attachmentChip: style({
    display: "inline-flex",
    alignItems: "center",
    gap: theme.space.xs,
    borderRadius: theme.borderRadius.sm,
    padding: "2px 4px 2px 8px",
    lineHeight: 1.6,
    maxWidth: "100%",
  }),
  attachmentName: style({
    maxWidth: "180px",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  }),
  attachmentRemove: style({
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: "2px",
    border: "none",
    background: "transparent",
    color: "inherit",
    cursor: "pointer",
    borderRadius: theme.borderRadius.sm,
  }),
};

export default styles;
