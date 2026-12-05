import { Card, Col, Text } from "@components/atoms";
import { formatYen } from "@utils";

export interface DashboardIncomeStatCardProps {
  title: string;
  revenue: number;
  expenses: number;
  income: number;
  incomeAfterDeduction: number;
}

/** 所得区分ごとの収入・経費・所得のカード。 */
export const DashboardIncomeStatCard = ({
  title,
  revenue,
  expenses,
  income,
  incomeAfterDeduction,
}: DashboardIncomeStatCardProps) => {
  return (
    <Card>
      <Col gap="sm">
        <Text variant="sectionTitle">{title}</Text>
        <Col gap="none">
          <Text variant="statLabel">収入</Text>
          <Text variant="statValue">{formatYen(revenue)}</Text>
        </Col>
        <Col gap="none">
          <Text variant="statLabel">経費</Text>
          <Text>{formatYen(expenses)}</Text>
        </Col>
        <Col gap="none">
          <Text variant="statLabel">所得（控除前）</Text>
          <Text>
            <strong>{formatYen(income)}</strong>
          </Text>
        </Col>
        <Col gap="none">
          <Text variant="statLabel">青色申告特別控除後</Text>
          <Text>
            <strong>{formatYen(incomeAfterDeduction)}</strong>
          </Text>
        </Col>
      </Col>
    </Card>
  );
};
