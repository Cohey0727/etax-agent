import { keyframes, style } from "@vanilla-extract/css";
import { theme } from "@configs";

// カードや詳細の出現アニメーション（小さく跳ねる）。
const popIn = keyframes({
  "0%": { opacity: 0, transform: "scale(0.97) translateY(6px)" },
  "60%": { opacity: 1, transform: "scale(1.01) translateY(0)" },
  "100%": { opacity: 1, transform: "scale(1) translateY(0)" },
});

const styles = {
  // 画像ギャラリー。
  galleryGrid: style({
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(110px, 1fr))",
    gap: theme.space.sm,
  }),
  galleryItem: style({
    position: "relative",
    borderRadius: theme.borderRadius.md,
    overflow: "hidden",
    border: `1px solid ${theme.color.border}`,
    aspectRatio: "1",
    background: theme.color.accentSoft,
  }),
  galleryButton: style({
    padding: 0,
    border: "none",
    background: "transparent",
    width: "100%",
    height: "100%",
    display: "block",
    cursor: "zoom-in",
  }),
  galleryImage: style({
    width: "100%",
    height: "100%",
    objectFit: "cover",
    display: "block",
  }),
  galleryDelete: style({
    position: "absolute",
    top: "6px",
    right: "6px",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    width: "28px",
    height: "28px",
    borderRadius: theme.borderRadius.pill,
    border: "none",
    background: "rgba(20, 18, 50, 0.72)",
    color: "#ffffff",
    cursor: "pointer",
  }),
  // 拡大表示（ライトボックス）。
  lightbox: style({
    position: "fixed",
    inset: 0,
    zIndex: 60,
    background: "rgba(15, 13, 40, 0.82)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: theme.space.lg,
    cursor: "zoom-out",
    animation: `${popIn} 0.25s ease`,
  }),
  lightboxImage: style({
    maxWidth: "92vw",
    maxHeight: "88vh",
    borderRadius: theme.borderRadius.lg,
    boxShadow: theme.shadow.card,
    objectFit: "contain",
  }),
  lightboxClose: style({
    position: "absolute",
    top: theme.space.md,
    right: theme.space.md,
  }),
  hiddenFileInput: style({
    display: "none",
  }),
};

export default styles;
