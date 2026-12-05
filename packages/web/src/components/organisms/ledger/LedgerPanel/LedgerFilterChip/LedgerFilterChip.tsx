import { Icon, Row, Text } from "@components/atoms";
import { LedgerFilterChipInput, LedgerFilterChipInputProps } from "../LedgerFilterChipInput";
import { filterFieldLabels } from "@utils/ledgerFilters";
import styles from "./LedgerFilterChip.css";

export interface LedgerFilterChipProps extends LedgerFilterChipInputProps {
  /** 削除ボタン。無いフィルター（期間）は常設なので渡さない。 */
  onRemove?: () => void;
}

/** フィルター1件分のチップ。項目名＋条件の入力＋削除ボタンで構成する。 */
export const LedgerFilterChip = ({ onRemove, ...inputProps }: LedgerFilterChipProps) => {
  const { field } = inputProps.filter;
  return (
    <Row gap="xs" align="center" wrap className={styles.filterChip}>
      <Text variant="caption">{filterFieldLabels[field]}</Text>
      <LedgerFilterChipInput {...inputProps} />
      {onRemove ? (
        <button
          type="button"
          className={styles.chipRemove}
          onClick={onRemove}
          aria-label={`${filterFieldLabels[field]}フィルターを削除`}
        >
          <Icon name="close" size={12} />
        </button>
      ) : null}
    </Row>
  );
};
