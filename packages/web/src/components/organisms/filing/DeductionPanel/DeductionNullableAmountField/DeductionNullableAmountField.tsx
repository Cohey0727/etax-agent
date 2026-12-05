import { Input, Row, Text } from "@components/atoms";
import { toAmount } from "@utils/amountInput";
import styles from "./DeductionNullableAmountField.css";

export interface DeductionNullableAmountFieldProps {
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
}

/** 空欄（対象なし）を許す金額の入力欄（1行）。 */
export const DeductionNullableAmountField = ({
  label,
  value,
  onChange,
}: DeductionNullableAmountFieldProps) => (
  <Row gap="sm">
    <Row gap="none" align="center" className={styles.fieldLabel}>
      <Text variant="muted">{label}</Text>
    </Row>
    <Input
      className={styles.fieldInput}
      type="number"
      value={value ?? ""}
      placeholder="対象がいなければ空欄"
      onChange={(e) => onChange(e.target.value === "" ? null : toAmount(e.target.value))}
      aria-label={label}
    />
  </Row>
);
