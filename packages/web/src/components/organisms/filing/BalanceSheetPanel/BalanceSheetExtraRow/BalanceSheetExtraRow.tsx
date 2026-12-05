import { BalanceSheetWireExtra } from "@etax/shared";
import { Input } from "@components/atoms";
import { toAmount } from "@utils/amountInput";
import styles from "./BalanceSheetExtraRow.css";

export interface BalanceSheetExtraRowProps {
  nameLabel: string;
  value: BalanceSheetWireExtra;
  onChange: (next: BalanceSheetWireExtra) => void;
}

/** 自由追加の科目1行（科目名＋期首・期末の金額入力）。 */
export const BalanceSheetExtraRow = ({ nameLabel, value, onChange }: BalanceSheetExtraRowProps) => (
  <div className={styles.row}>
    <Input
      value={value.name}
      placeholder={nameLabel}
      onChange={(e) => onChange({ ...value, name: e.target.value })}
      aria-label={`${nameLabel}の科目名`}
    />
    <Input
      className={styles.amountInput}
      type="number"
      value={value.opening}
      onChange={(e) => onChange({ ...value, opening: toAmount(e.target.value) })}
      aria-label={`${nameLabel}（期首）`}
    />
    <Input
      className={styles.amountInput}
      type="number"
      value={value.closing}
      onChange={(e) => onChange({ ...value, closing: toAmount(e.target.value) })}
      aria-label={`${nameLabel}（期末）`}
    />
  </div>
);
