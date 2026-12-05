import { style } from "@vanilla-extract/css";
import { mediaquery } from "@configs";

const styles = {
  // 入力欄のラベル列。幅を固定して入力欄の左端を揃える（ExpandedIncomePanel と同じ）。
  fieldLabel: style({
    flex: "1 1 100%",
    display: "flex",
    alignItems: "center",
    "@media": {
      [mediaquery.sm]: { flex: "0 0 210px" },
    },
  }),
  // 金額の入力欄。数字を右寄せにする。
  fieldInput: style({
    flex: "1 1 100%",
    "@media": {
      [mediaquery.sm]: { flex: "1 1 auto" },
    },
    textAlign: "right",
  }),
  // テキストの入力欄（名称など、左寄せ）。
  fieldText: style({
    flex: "1 1 100%",
    "@media": {
      [mediaquery.sm]: { flex: "1 1 auto" },
    },
  }),
  // 計算結果の金額表示（右寄せ）。
  resultValue: style({
    flex: "1 1 auto",
    textAlign: "right",
  }),
};

export default styles;
