import { style } from "@vanilla-extract/css";
import { mediaquery } from "@configs";

// 左右分割の土台。狭い画面ではブランドを上、フォームを下に積む。
const styles = {
  root: style({
    display: "flex",
    flexDirection: "column",
    minHeight: "100dvh",
    "@media": {
      [mediaquery.lg]: { flexDirection: "row" },
    },
  }),
};

export default styles;
