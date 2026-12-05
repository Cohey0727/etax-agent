import { Row, Text } from "@components/atoms";
import styles from "./BusinessStartCheckRow.css";

export interface BusinessStartCheckRowProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** ラベルを左列に置く（単独行のチェック用）。 */
  wide?: boolean;
}

export const BusinessStartCheckRow = ({
  label,
  checked,
  onChange,
  wide,
}: BusinessStartCheckRowProps) => (
  <Row gap="sm" align="center">
    {wide ? (
      <Row gap="none" align="center" className={styles.fieldLabel}>
        <Text variant="muted">{label}</Text>
      </Row>
    ) : null}
    <label>
      <Row gap="sm" align="center">
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          aria-label={label}
        />
        {wide ? null : <Text variant="muted">{label}</Text>}
      </Row>
    </label>
  </Row>
);
