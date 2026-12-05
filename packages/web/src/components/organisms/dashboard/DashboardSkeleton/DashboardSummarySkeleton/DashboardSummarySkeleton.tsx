import { Card, Col, Row, SkeletonBar, Text } from "@components/atoms";
import styles from "./DashboardSummarySkeleton.css";

const statCardTitles: readonly string[] = ["事業所得", "不動産所得", "青色申告特別控除"];

const statValueWidths: readonly string[] = ["62%", "48%", "70%", "56%"];

const taxBarWidths: readonly string[] = ["64%", "40%", "22%"];

export const DashboardSummarySkeleton = ({ year }: { year: number }) => (
  <Col gap="md">
    <SkeletonBar width="46%" height={14} />
    <div className={styles.statGrid}>
      {statCardTitles.map((title) => (
        <Card key={title}>
          <Col gap="sm">
            <Text variant="sectionTitle">{title}</Text>
            {statValueWidths.map((width) => (
              <Col key={width} gap="none" aria-hidden="true">
                <SkeletonBar width="38%" height={11} />
                <SkeletonBar width={width} height={20} />
              </Col>
            ))}
          </Col>
        </Card>
      ))}
    </div>
    <Card>
      <Col gap="sm">
        <Text variant="sectionTitle">消費税 — 3方式の比較（{year}年）</Text>
        <SkeletonBar width="72%" height={14} />
        <Col gap="sm" aria-hidden="true">
          {taxBarWidths.map((width) => (
            <Row key={width} gap="sm" align="center">
              <SkeletonBar width="120px" height={14} />
              <SkeletonBar width={width} height={14} radius={4} />
              <SkeletonBar width="76px" height={14} />
            </Row>
          ))}
        </Col>
      </Col>
    </Card>
  </Col>
);
