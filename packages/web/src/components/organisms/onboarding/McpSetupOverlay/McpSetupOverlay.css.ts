import { keyframes, style } from "@vanilla-extract/css";
import { theme } from "@configs";

// 入場とスライド切り替えはフェードのみ（バウンス・スプリングは使わない）。
const fadeIn = keyframes({
  "0%": { opacity: 0 },
  "100%": { opacity: 1 },
});

const styles = {
  // 画面全体を覆う固定レイヤー。パネルを中央に置く。
  root: style({
    position: "fixed",
    inset: 0,
    zIndex: 90,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: theme.space.md,
    animation: `${fadeIn} 0.3s ease both`,
  }),
  backdrop: style({
    position: "absolute",
    inset: 0,
    background: "rgba(15, 13, 40, 0.45)",
  }),
  panel: style({
    position: "relative",
    display: "flex",
    flexDirection: "column",
    width: "min(720px, 94vw)",
    maxHeight: "92vh",
    background: theme.color.surface,
    borderRadius: theme.borderRadius.lg,
    boxShadow: theme.shadow.cardHover,
  }),
  header: style({
    display: "flex",
    alignItems: "center",
    justifyContent: "flex-end",
    padding: `${theme.space.sm} ${theme.space.md}`,
    flexShrink: 0,
  }),
  body: style({
    overflowY: "auto",
    padding: `0 ${theme.space.lg} ${theme.space.lg}`,
  }),
  // スライドの切り替えは控えめなフェードで表す。
  slide: style({
    animation: `${fadeIn} 0.25s ease both`,
  }),
  codeBlock: style({
    margin: 0,
    padding: theme.space.md,
    background: theme.color.bg,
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
  footer: style({
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: theme.space.md,
    padding: `${theme.space.md} ${theme.space.lg}`,
    borderTop: `1px solid ${theme.color.lineSoft}`,
    flexShrink: 0,
  }),
  dot: style({
    width: 8,
    height: 8,
    borderRadius: "50%",
    background: theme.color.borderStrong,
  }),
  dotActive: style({
    background: theme.color.accent,
  }),
};

export default styles;
