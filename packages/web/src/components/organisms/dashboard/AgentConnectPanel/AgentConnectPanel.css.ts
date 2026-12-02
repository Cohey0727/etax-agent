import { style } from "@vanilla-extract/css";
import { theme } from "@configs";

const styles = {
  // 設定スニペット（JSON / TOML）を等幅で出すブロック。角丸は付けず、
  // 横スクロールで崩さない。
  codeBlock: style({
    margin: 0,
    padding: theme.space.md,
    background: theme.color.bg,
    borderRadius: 0,
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
    fontSize: theme.fontSizes.base,
    lineHeight: theme.lineHeight.normal,
    overflowX: "auto",
    whiteSpace: "pre",
  }),
  // エンドポイント表示欄。コピーアイコンは枠内の右端に置く。
  fieldWrap: style({
    position: "relative",
  }),
  endpointInput: style({
    width: "100%",
    paddingRight: "44px",
    fontSize: theme.fontSizes.base,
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

  // 項目ラベル。本文サイズで太字にし、小さな補助ラベルにはしない。
  fieldLabel: style({
    fontWeight: theme.fontWeight.semibold,
  }),
};

export default styles;
