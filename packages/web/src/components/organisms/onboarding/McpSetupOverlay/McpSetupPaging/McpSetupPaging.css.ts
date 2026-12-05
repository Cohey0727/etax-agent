import { style } from "@vanilla-extract/css";
import { theme, mediaquery } from "@configs";

const styles = {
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
    position: "absolute",
    left: "50%",
    bottom: "44px",
    transform: "translateX(-50%)",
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
    transform: "rotate(90deg)",
  }),
  chevronNext: style({
    transform: "rotate(-90deg)",
  }),
};

export default styles;
