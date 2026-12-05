import { Col, Row, Text } from "@components/atoms";
import { formatYen } from "@utils";
import styles from "./BalanceSummaryCategoryList.css";

interface CategoryAmount {
  category: string;
  amount: number;
}

const barFillClass: Record<"income" | "expense", string> = {
  income: styles.barFillIncome,
  expense: styles.barFillExpense,
};

export const BalanceSummaryCategoryList = ({
  title,
  rows,
  tone,
}: {
  title: string;
  rows: readonly CategoryAmount[];
  tone: "income" | "expense";
}) => {
  const total = rows.reduce((sum, row) => sum + row.amount, 0);
  const max = Math.max(1, ...rows.map((row) => row.amount));
  return (
    <Col gap="sm">
      <Text variant="statLabel">{title}</Text>
      {rows.length === 0 ? (
        <Text variant="muted">なし</Text>
      ) : (
        rows.map((row) => (
          <Col key={row.category} gap="none">
            <Row align="center" justify="spaceBetween">
              <Text variant="muted">{row.category}</Text>
              <Text className={styles.amount}>
                {formatYen(row.amount)}
                <Text variant="muted">
                  （{total > 0 ? Math.round((row.amount / total) * 100) : 0}%）
                </Text>
              </Text>
            </Row>
            <div className={styles.barTrack}>
              <div
                className={barFillClass[tone]}
                style={{ width: `${Math.round((row.amount / max) * 100)}%` }}
              />
            </div>
          </Col>
        ))
      )}
    </Col>
  );
};
