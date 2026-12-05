import { Row, Select, Text } from "@components/atoms";
import styles from "./LabeledSelectField.css";

export interface LabeledSelectFieldProps {
  label: string;
  value: string;
  options: readonly { value: string; label: string }[];
  onChange: (value: string) => void;
}

/**
 * ラベル列つきの選択欄（1行）。ラベル列の幅をそろえて、
 * 縦に並べたときに選択欄の左端が揃うようにする。
 */
export const LabeledSelectField = ({
  label,
  value,
  options,
  onChange,
}: LabeledSelectFieldProps) => (
  <Row gap="sm" align="center">
    <Row align="center" className={styles.label}>
      <Text variant="muted">{label}</Text>
    </Row>
    <Select
      className={styles.select}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label={label}
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </Select>
  </Row>
);
