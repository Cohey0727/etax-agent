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
    fontSize: theme.fontSizes.sm,
    lineHeight: theme.lineHeight.normal,
    overflowX: "auto",
    whiteSpace: "pre",
  }),
  // エンドポイント表示欄。URL が見切れないよう、コピーボタンを除いた残り幅いっぱいに広げる。
  endpointInput: style({
    flex: 1,
    minWidth: 0,
  }),
};

export default styles;
