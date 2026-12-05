import { style } from "@vanilla-extract/css";
import { theme } from "@configs";

const styles = {
  // 推移グラフのセンタリング（実物は chartWrap で中央寄せ）。
  chartCenter: style({
    display: "flex",
    justifyContent: "center",
  }),
  chartInner: style({
    width: "fit-content",
  }),
  // 推移グラフの描画域。ベースライン（下辺の罫）に棒を立てる。
  chart: style({
    display: "flex",
    alignItems: "flex-end",
    gap: "44px",
    height: "158px",
    padding: "0 8px",
    borderBottom: `2px solid ${theme.color.lineSoft}`,
  }),
  // 年度1グループ分（3本の棒）。
  chartGroup: style({
    display: "flex",
    alignItems: "flex-end",
    gap: "8px",
  }),
  // 棒1本分（値ラベル＋棒）。
  barCol: style({
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "4px",
  }),
  // 年度ラベルの並び（棒グループと同じ幅・間隔で揃える）。
  yearRow: style({
    display: "flex",
    gap: "44px",
    padding: "8px 8px 0",
  }),
  yearCell: style({
    width: "106px",
    display: "flex",
    justifyContent: "center",
  }),
  // 推移表の行（罫線つき、金額列は右寄せ）。
  tableRow: style({
    display: "grid",
    gridTemplateColumns: "64px 1fr 1fr 1fr",
    alignItems: "center",
    padding: "8px 0",
    borderTop: `1px solid ${theme.color.lineSoft}`,
  }),
  tableCellRight: style({
    display: "flex",
    justifyContent: "flex-end",
  }),
};

export default styles;
