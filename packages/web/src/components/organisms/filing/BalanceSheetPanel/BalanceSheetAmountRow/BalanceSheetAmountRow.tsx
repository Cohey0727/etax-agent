import { Input, Text } from "@components/atoms";
import { toAmount } from "@utils/amountInput";
import styles from "./BalanceSheetAmountRow.css";

export interface BalanceSheetAmountRowProps {
  label: string;
  /** 期首の金額。null の行は期首欄が無い（事業主貸・事業主借）。 */
  opening: number | null;
  closing: number;
  onOpening?: (value: number) => void;
  onClosing: (value: number) => void;
}

/** 科目1行（期首・期末の金額入力）。 */
export const BalanceSheetAmountRow = ({
  label,
  opening,
  closing,
  onOpening,
  onClosing,
}: BalanceSheetAmountRowProps) => (
  <div className={styles.row}>
    <Text variant="muted">{label}</Text>
    {opening === null || !onOpening ? (
      <span className={styles.cell}>―</span>
    ) : (
      <Input
        className={styles.amountInput}
        type="number"
        value={opening}
        onChange={(e) => onOpening(toAmount(e.target.value))}
        aria-label={`${label}（期首）`}
      />
    )}
    <Input
      className={styles.amountInput}
      type="number"
      value={closing}
      onChange={(e) => onClosing(toAmount(e.target.value))}
      aria-label={`${label}（期末）`}
    />
  </div>
);
