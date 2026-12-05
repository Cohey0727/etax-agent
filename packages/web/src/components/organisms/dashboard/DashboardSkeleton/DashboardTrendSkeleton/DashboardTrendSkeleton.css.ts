import { style } from "@vanilla-extract/css";
import { theme } from "@configs";

const styles = {
  // 推移グラフのセンタリング（実物は chartWrap で中央寄せ）。
  chartCenter: style({}),
  chartInner: style({
    width: "fit-content",
  }),
  // 推移グラフの描画域。ベースライン（下辺の罫）に棒を立てる。
  // 実物のグラフと同じ 44px 間隔で年度グループを横に並べる（間隔トークンに無い値のため格子で組む）。
  chart: style({
    display: "grid",
    gridAutoFlow: "column",
    gridAutoColumns: "max-content",
    alignItems: "end",
    columnGap: "44px",
    height: "158px",
    padding: "0 8px",
    borderBottom: `2px solid ${theme.color.lineSoft}`,
  }),
  // 年度1グループ分（3本の棒）。
  chartGroup: style({}),
  // 棒1本分（値ラベル＋棒）。
  barCol: style({}),
  // 年度ラベルの並び（棒グループと同じ幅・間隔で揃える）。
  yearRow: style({
    display: "grid",
    gridAutoFlow: "column",
    gridAutoColumns: "max-content",
    columnGap: "44px",
    padding: "8px 8px 0",
  }),
  yearCell: style({
    width: "106px",
  }),
  // 推移表の行（罫線つき、金額列は右寄せ）。
  tableRow: style({
    display: "grid",
    gridTemplateColumns: "64px 1fr 1fr 1fr",
    alignItems: "center",
    padding: "8px 0",
    borderTop: `1px solid ${theme.color.lineSoft}`,
  }),
  tableCellRight: style({}),
};

export default styles;
