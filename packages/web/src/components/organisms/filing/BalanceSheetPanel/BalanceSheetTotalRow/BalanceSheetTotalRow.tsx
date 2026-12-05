import { clsx } from "clsx";
import { formatYen } from "@utils";
import styles from "./BalanceSheetTotalRow.css";

/** 合計行（表示のみ）。 */
export const BalanceSheetTotalRow = ({
  label,
  opening,
  closing,
}: {
  label: string;
  opening: number;
  closing: number;
}) => (
  <div className={clsx(styles.row, styles.totalRow)}>
    <span>{label}</span>
    <span className={styles.cell}>{formatYen(opening)}</span>
    <span className={styles.cell}>{formatYen(closing)}</span>
  </div>
);
