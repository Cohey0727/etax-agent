import { style } from "@vanilla-extract/css";

const styles = {
  // 長いメールアドレスや URL でもカードからはみ出さないよう、どこでも折り返す。
  longValue: style({
    minWidth: 0,
    overflowWrap: "anywhere",
  }),
};

export default styles;
