import { style } from "@vanilla-extract/css";
import { mediaquery } from "@configs";

// 左右分割の土台。狭い画面ではブランドを上、フォームを下に積む。
const styles = {
  // 1024px で縦積みと横並びを切り替える。子を作り直さないよう、要素は変えずに格子の列だけを変える。
  root: style({
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    alignContent: "start",
    minHeight: "100dvh",
    "@media": {
      [mediaquery.lg]: {
        gridTemplateColumns: "minmax(0, 46fr) minmax(0, 54fr)",
        alignContent: "stretch",
      },
    },
  }),
};

export default styles;
