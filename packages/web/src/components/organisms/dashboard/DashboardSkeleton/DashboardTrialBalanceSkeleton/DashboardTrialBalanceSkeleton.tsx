import { Card, Col, Row, SkeletonBar, Text } from "@components/atoms";

const trialRows: readonly number[] = [1, 2, 3, 4, 5];

export const DashboardTrialBalanceSkeleton = ({ year }: { year: number }) => (
  <Card>
    <Col gap="sm">
      <Text variant="sectionTitle">損益計算書（実績）— {year}年</Text>
      <SkeletonBar width="58%" height={14} />
      <Col gap="sm" aria-hidden="true">
        {trialRows.map((row) => (
          <Row key={row} gap="md">
            <SkeletonBar width="22%" />
            <SkeletonBar width="12%" />
            <SkeletonBar width="18%" />
            <SkeletonBar width="18%" />
            <SkeletonBar width="18%" />
          </Row>
        ))}
      </Col>
    </Col>
  </Card>
);
