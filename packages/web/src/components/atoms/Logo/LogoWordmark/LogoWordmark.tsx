import styles from "./LogoWordmark.css";
import { LogoTone } from "../Logo";

// ワードマークは「e」だけ色を変える（brand: accent / 紺、reversed: ラベンダー / 白）。
export const LogoWordmark = ({ tone }: { tone: LogoTone }) => {
  const dark = tone === "reversed";
  return (
    <text
      x="292"
      y="176"
      fontFamily="'Noto Sans','Noto Sans JP',sans-serif"
      fontSize="148"
      fontWeight="900"
      letterSpacing="-2"
    >
      <tspan className={dark ? styles.fillLavender : styles.fillAccent}>e</tspan>
      <tspan className={dark ? styles.fillOnNavy : styles.fillNavy}>TaxAgent</tspan>
    </text>
  );
};
