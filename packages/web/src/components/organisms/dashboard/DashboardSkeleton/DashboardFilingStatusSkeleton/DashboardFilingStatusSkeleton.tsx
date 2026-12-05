import { Card, Col, Row, SkeletonBar, Text } from "@components/atoms";

const statusLabels: readonly string[] = ["帳簿", "収支", "控除・計算"];

export const DashboardFilingStatusSkeleton = ({ year }: { year: number }) => (
  <Card>
    <Col gap="md">
      <Col gap="sm">
        <Text variant="sectionTitle">申告ステータス — {year}年分</Text>
        <Text variant="muted">
          収支と控除・計算の進捗表示です。ステータスの変更は確定申告画面で行います。 提出は e-Tax
          で行います。
        </Text>
      </Col>
      <Col gap="sm" aria-hidden="true">
        {statusLabels.map((label) => (
          <Row key={label} gap="md" align="center">
            <Text>{label}</Text>
            <SkeletonBar width="64px" height={12} />
          </Row>
        ))}
      </Col>
      <SkeletonBar width="190px" height={32} radius={10} />
    </Col>
  </Card>
);
