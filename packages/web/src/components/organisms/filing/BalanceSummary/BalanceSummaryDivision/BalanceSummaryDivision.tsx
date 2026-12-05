import { Col, Row, Text } from "@components/atoms";
import { formatYen } from "@utils";
import styles from "./BalanceSummaryDivision.css";

export const BalanceSummaryDivision = ({
  title,
  revenue,
  expenses,
}: {
  title: string;
  revenue: number;
  expenses: number;
}) => (
  <Col gap="sm">
    <Text variant="statLabel">{title}</Text>
    <Row align="center" justify="spaceBetween">
      <Text variant="muted">収入</Text>
      <Text className={styles.amount}>{formatYen(revenue)}</Text>
    </Row>
    <Row align="center" justify="spaceBetween">
      <Text variant="muted">経費</Text>
      <Text className={styles.amount}>{formatYen(expenses)}</Text>
    </Row>
    <Row align="center" justify="spaceBetween" className={styles.subtotalRow}>
      <Text>差引</Text>
      <Text className={styles.amount}>{formatYen(revenue - expenses)}</Text>
    </Row>
  </Col>
);
