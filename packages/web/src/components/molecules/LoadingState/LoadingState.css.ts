import { style } from "@vanilla-extract/css";

const base = style({
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  width: "100%",
});

const styles = {
  root: style([base, { minHeight: "240px" }]),
  fullScreen: style([base, { minHeight: "100dvh" }]),
};

export default styles;
