import { Input, Row, Text } from "@components/atoms";
import styles from "./LabeledTextField.css";

export interface LabeledTextFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  /** 入力欄の種類（日付なら "date"）。 */
  type?: string;
}

/**
 * ラベル列つきのテキスト入力欄（1行）。ラベル列の幅をそろえて、
 * 縦に並べたときに入力欄の左端が揃うようにする。
 */
export const LabeledTextField = ({
  label,
  value,
  onChange,
  placeholder,
  type = "text",
}: LabeledTextFieldProps) => (
  <Row gap="sm">
    <Row align="center" className={styles.label}>
      <Text variant="muted">{label}</Text>
    </Row>
    <Input
      className={styles.input}
      type={type}
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      aria-label={label}
    />
  </Row>
);
