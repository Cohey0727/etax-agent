import { style } from "@vanilla-extract/css";
import { mediaquery } from "@configs";

const styles = {
  // 入力欄のラベル列。幅を固定して入力欄の左端を揃える。
  fieldLabel: style({
    flex: "1 1 100%",
    display: "flex",
    alignItems: "center",
    "@media": {
      // 狭い画面ではラベルを入力欄の上に積む（210px固定だと入力欄が潰れるため）。
      [mediaquery.sm]: { flex: "0 0 210px" },
    },
  }),
  // テキスト入力欄。
  fieldInput: style({
    flex: "1 1 100%",
    "@media": {
      [mediaquery.sm]: { flex: "1 1 auto" },
    },
  }),
  // 人数などの短い入力欄。
  fieldInputNarrow: style({
    flex: "1 1 100%",
    "@media": {
      [mediaquery.sm]: { flex: "0 1 110px" },
    },
  }),
};

export default styles;
