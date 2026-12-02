import { keyframes, style } from "@vanilla-extract/css";
import { theme } from "@configs";

// 入場とスライド切り替えはフェードのみ（バウンス・スプリングは使わない）。
const fadeIn = keyframes({
  "0%": { opacity: 0 },
  "100%": { opacity: 1 },
});

const styles = {
  // 画面全体を覆う固定レイヤー。フルモーダルとして全面に広げる。
  root: style({
    position: "fixed",
    inset: 0,
    zIndex: 90,
    animation: `${fadeIn} 0.3s ease both`,
  }),
  // スモーキーな背面。濃紺の煙幕にブラーを重ね、背後の画面を沈ませる。
  backdrop: style({
    position: "absolute",
    inset: 0,
    background: "linear-gradient(160deg, rgba(34, 26, 99, 0.62), rgba(13, 12, 26, 0.78))",
    backdropFilter: "blur(10px) saturate(130%)",
  }),
  // グラスモーフィズムのパネル。半透明の面に強いブラーをかけ、
  // スモーキーな背面を透かして奥行きを出す。本文は中央のカラムに寄せる。
  panel: style({
    position: "relative",
    width: "100%",
    height: "100dvh",
    background: `linear-gradient(155deg, color-mix(in srgb, ${theme.color.surface} 76%, transparent), color-mix(in srgb, ${theme.color.surface} 54%, transparent))`,
    backdropFilter: "blur(26px) saturate(160%)",
  }),
  header: style({
    padding: `${theme.space.sm} ${theme.space.md}`,
    flexShrink: 0,
  }),
  body: style({
    overflowY: "auto",
    flex: "1 1 auto",
    minHeight: 0,
    width: "min(720px, 100%)",
    margin: "0 auto",
    padding: `0 ${theme.space.lg} ${theme.space.lg}`,
  }),
  // スライドの切り替えは控えめなフェードで表す。
  slide: style({
    animation: `${fadeIn} 0.25s ease both`,
  }),
  codeBlock: style({
    margin: 0,
    padding: theme.space.md,
    background: `color-mix(in srgb, ${theme.color.bg} 62%, transparent)`,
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
  footer: style({
    padding: `${theme.space.md} ${theme.space.lg}`,
    borderTop: `1px solid color-mix(in srgb, ${theme.color.lineSoft} 70%, transparent)`,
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
