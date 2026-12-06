import { style } from "@vanilla-extract/css";
import { theme } from "@configs";

const styles = {
  // 設定テキスト（プロンプト／スニペット）を等幅で出すブロック。
  // 右上のコピーアイコンに文字が被らないよう右側に余白を取る。横スクロールで崩さない。
  codeBlock: style({
    margin: 0,
    padding: `${theme.space.md} 48px ${theme.space.md} ${theme.space.md}`,
    background: theme.color.bg,
    borderRadius: theme.borderRadius.md,
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
    fontSize: theme.fontSizes.base,
    lineHeight: theme.lineHeight.normal,
    overflowX: "auto",
    whiteSpace: "pre",
  }),
  // 設定テキストのエリア。コピーは右上のアイコンボタンで受け持つ。
  promptWrap: style({
    position: "relative",
  }),
  // アイコンだけのコピーボタン（素の button に当てる見た目）。
  copyIconButton: style({
    position: "absolute",
    top: "6px",
    right: "6px",
    padding: "6px",
    background: "transparent",
    border: "none",
    color: theme.color.muted,
    cursor: "pointer",
    selectors: {
      "&:hover": { color: theme.color.text },
    },
  }),
  // ツール一覧は件数が多いので高さを絞ってスクロールさせる。
  toolList: style({
    maxHeight: "320px",
    overflowY: "auto",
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
