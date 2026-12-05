import { Text } from "@components/atoms";
import { formatYen } from "@utils";
import styles from "./TrialBalanceBalanceNote.css";

/** 貸借の一致・不一致の注記。 */
export const TrialBalanceBalanceNote = ({
  label,
  balanced,
  diff,
}: {
  label: string;
  balanced: boolean;
  diff: number;
}) =>
  balanced ? (
    <Text variant="caption">{label}の貸借は一致しています。</Text>
  ) : (
    <Text variant="caption">
      <span className={styles.amountNegative}>
        {label}の貸借が一致していません（差額 {formatYen(diff)}）。
      </span>
    </Text>
  );
