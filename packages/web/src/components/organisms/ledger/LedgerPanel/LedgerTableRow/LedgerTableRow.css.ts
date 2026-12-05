import { keyframes, style } from "@vanilla-extract/css";
import { theme, mediaquery } from "@configs";
import { ROW_REMOVE_ANIMATION_MS } from "@utils/ledgerOptions";

// 削除が確定した行の退場（右へ滑りながら消える）。
const rowDelete = keyframes({
  "0%": { opacity: 1, transform: "translateX(0)" },
  "100%": { opacity: 0, transform: "translateX(40px)" },
});

// 削除の武装中を知らせる鼓動。
const armedPulse = keyframes({
  "0%": { transform: "scale(1)" },
  "50%": { transform: "scale(1.14)" },
  "100%": { transform: "scale(1)" },
});

const styles = {
  cellInput: style({
    width: "100%",
    minWidth: "76px",
  }),
  // 表の中の入力は詰めて出す（丸み・余白を落として全カラムが収まるように）。
  cellControl: style({
    height: "28px",
    padding: "0 6px",
    borderRadius: "4px",
    fontSize: theme.fontSizes.xs,
  }),
  cellSelect: style({
    height: "28px",
    padding: "0 20px 0 6px",
    borderRadius: "4px",
    fontSize: theme.fontSizes.xs,
    backgroundPosition: "right 6px center",
  }),
  // 操作列はアイコンボタンを必ず横並びにする。表の列幅計算で潰れてボタンが
  // 縦に積まれるのを防ぐため、セルは折り返し禁止、行は内容幅に固定する。
  // 広い画面では右端に固定し、横スクロールしても操作列が隠れないようにする。
  // 狭い画面では固定をやめ、表と一緒にスクロールさせる（固定すると表示領域を圧迫する）。
  actionsCell: style({
    whiteSpace: "nowrap",
    position: "static",
    right: 0,
    background: theme.color.surface,
    boxShadow: "none",
    zIndex: 1,
    "@media": {
      [mediaquery.sm]: {
        position: "sticky",
        boxShadow: "-10px 0 14px -10px rgba(34, 26, 99, 0.35)",
      },
    },
  }),
  actionsRow: style({
    width: "max-content",
  }),
  // 行操作のアイコンボタン。表の詰めた行高（28px）に合わせた正方形にする。
  iconButton: style({
    width: "28px",
    height: "28px",
    padding: 0,
  }),
  // 削除の武装中はボタンを鼓動させて、状態に気づけるようにする。
  armedButton: style({
    animation: `${armedPulse} 0.9s ease-in-out infinite`,
  }),
  // 削除が確定した行の退場アニメーション。
  rowDeleting: style({
    animation: `${rowDelete} ${ROW_REMOVE_ANIMATION_MS}ms ${theme.animation.spring} forwards`,
  }),
  // 事業割合の入力行は、% の単位が下に折り返さないよう折り返し禁止にする。
  ratioRow: style({
    flexWrap: "nowrap",
  }),
  ratioUnit: style({
    flexShrink: 0,
  }),
  descriptionInput: style({
    width: "100%",
    minWidth: "140px",
  }),
  amountInput: style({
    width: "100%",
    minWidth: "88px",
    textAlign: "right",
  }),
  // 事業割合（家事按分）の入力。% の単位と並べても潰れない幅にする。
  ratioInput: style({
    width: "64px",
    minWidth: "64px",
    textAlign: "right",
  }),
  // 按分根拠メモの入力（割合が100%未満の行だけ出す）。
  basisInput: style({
    width: "100%",
    minWidth: "120px",
  }),
};

export default styles;
