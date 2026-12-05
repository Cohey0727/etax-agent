import { Row, Text } from "@components/atoms";
import { formatJapaneseDate } from "@utils";
import styles from "./BusinessStartDeadlineRow.css";

export interface BusinessStartDeadlineRowProps {
  name: string;
  deadline: { date: string; rule: string };
}

/** 届出の名前と提出期限（期限の根拠つき）の1行。 */
export const BusinessStartDeadlineRow = ({ name, deadline }: BusinessStartDeadlineRowProps) => (
  <Row gap="sm" wrap="always">
    <Row gap="none" align="center" className={styles.fieldLabel}>
      <Text variant="muted">{name}</Text>
    </Row>
    <Text>
      {formatJapaneseDate(deadline.date)}まで（{deadline.rule}）
    </Text>
  </Row>
);
