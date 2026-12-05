import { Card, Col, Row, SkeletonBar, Text } from "@components/atoms";
import styles from "./DashboardBreakdownSkeleton.css";

const breakdownTitles: readonly string[] = ["収入の内訳", "支出の内訳"];

const legendRows: readonly number[] = [1, 2, 3, 4];

export const DashboardBreakdownSkeleton = ({ year }: { year: number }) => (
  <Card>
    <Col gap="md">
      <Text variant="sectionTitle">収入・支出の内訳 — {year}年</Text>
      <div className={styles.breakdownGrid}>
        {breakdownTitles.map((title) => (
          <Col key={title} gap="sm">
            <Text variant="statLabel">{title}</Text>
            <div className={styles.donut} aria-hidden="true" />
            <Col gap="sm" aria-hidden="true">
              {legendRows.map((row) => (
                <Row key={row} gap="sm" align="center">
                  <SkeletonBar width="12px" height={12} radius={3} />
                  <SkeletonBar width="34%" height={13} />
                  <SkeletonBar width="64px" height={13} />
                  <SkeletonBar width="30px" height={13} />
                </Row>
              ))}
            </Col>
          </Col>
        ))}
      </div>
    </Col>
  </Card>
);
