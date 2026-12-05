import { TrialBalanceBsRow } from "@types";
import { formatYen } from "@utils";
import styles from "./TrialBalanceBsRowLine.css";

/** 貸借対照表の科目1行（期首・期末）。 */
export const TrialBalanceBsRowLine = ({ row }: { row: TrialBalanceBsRow }) => (
  <div className={styles.bsRow}>
    <span>{row.label}</span>
    <span className={styles.cell}>{formatYen(row.opening)}</span>
    <span className={styles.cell}>{formatYen(row.closing)}</span>
  </div>
);
