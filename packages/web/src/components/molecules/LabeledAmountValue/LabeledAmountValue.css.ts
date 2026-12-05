import { style } from "@vanilla-extract/css";
import { mediaquery } from "@configs";

const styles = {
  // ラベル列。狭い画面では金額の上に積み、広い画面では入力欄のラベル列と同じ幅にする。
  label: style({
    flex: "1 1 100%",
    "@media": {
      [mediaquery.sm]: { flex: "0 0 210px" },
    },
  }),
  amount: style({
    flex: "1 1 auto",
    textAlign: "right",
  }),
};

export default styles;
