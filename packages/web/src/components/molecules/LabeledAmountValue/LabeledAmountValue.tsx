import { Row, Text } from "@components/atoms";
import { formatYen } from "@utils";
import styles from "./LabeledAmountValue.css";

export interface LabeledAmountValueProps {
  label: string;
  amount: number;
}

/**
 * ラベル列つきの金額の表示（1行、右寄せ）。計算結果の行に使い、
 * ラベル列の幅を入力欄（LabeledAmountField）とそろえる。
 */
export const LabeledAmountValue = ({ label, amount }: LabeledAmountValueProps) => (
  <Row gap="sm">
    <Row align="center" className={styles.label}>
      <Text variant="muted">{label}</Text>
    </Row>
    <Text className={styles.amount}>{formatYen(amount)}</Text>
  </Row>
);
