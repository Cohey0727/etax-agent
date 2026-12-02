import { style } from "@vanilla-extract/css";
import { theme } from "@configs";

const styles = {
  // 発行直後のキー表示欄。コピーアイコンは枠内の右端に置く。
  fieldWrap: style({
    position: "relative",
  }),
  keyInput: style({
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
