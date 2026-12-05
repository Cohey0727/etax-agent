import { Card, Col, Row, SkeletonBar, Text } from "@components/atoms";
import styles from "./DashboardTrendSkeleton.css";

/** 推移グラフの棒の高さ（売上・経費・収支、年度の古い順）。実データの傾向に近い形にする。 */
const trendBarHeights: readonly (readonly number[])[] = [
  [112, 44, 68],
  [86, 62, 24],
  [118, 48, 70],
  [104, 30, 74],
];

const trendYears: readonly string[] = ["2023年", "2024年", "2025年", "2026年"];

const trendLegend: readonly string[] = ["売上", "経費", "収支"];

const trendTableRows: readonly number[] = [1, 2, 3, 4];

export const DashboardTrendSkeleton = () => (
  <Card>
    <Col gap="md">
      <Row gap="md" align="center" justify="spaceBetween" wrap="always">
        <Text variant="sectionTitle">年ごとの推移</Text>
        <Row gap="md" align="center">
          {trendLegend.map((label) => (
            <Row key={label} gap="sm" align="center">
              <SkeletonBar width="12px" height={12} radius={3} />
              <Text variant="muted">{label}</Text>
            </Row>
          ))}
        </Row>
      </Row>
      <Row
        gap="none"
        align="stretch"
        justify="center"
        className={styles.chartCenter}
        aria-hidden="true"
      >
        <div className={styles.chartInner}>
          <div className={styles.chart}>
            {trendBarHeights.map((group, groupIndex) => (
              <Row gap="sm" align="end" key={groupIndex} className={styles.chartGroup}>
                {group.map((height, barIndex) => (
                  <Col gap="xs" align="center" key={barIndex} className={styles.barCol}>
                    <SkeletonBar width="26px" height={9} />
                    <SkeletonBar width="30px" height={height} radius={4} />
                  </Col>
                ))}
              </Row>
            ))}
          </div>
          <div className={styles.yearRow}>
            {trendYears.map((label) => (
              <Row
                gap="none"
                align="stretch"
                justify="center"
                key={label}
                className={styles.yearCell}
              >
                <Text variant="muted">{label}</Text>
              </Row>
            ))}
          </div>
        </div>
      </Row>
      <div aria-hidden="true">
        <div className={styles.tableRow}>
          <SkeletonBar width="36px" height={12} />
          <Row gap="none" align="stretch" justify="end" className={styles.tableCellRight}>
            <SkeletonBar width="36px" height={12} />
          </Row>
          <Row gap="none" align="stretch" justify="end" className={styles.tableCellRight}>
            <SkeletonBar width="36px" height={12} />
          </Row>
          <Row gap="none" align="stretch" justify="end" className={styles.tableCellRight}>
            <SkeletonBar width="36px" height={12} />
          </Row>
        </div>
        {trendTableRows.map((row) => (
          <div key={row} className={styles.tableRow}>
            <SkeletonBar width="44px" height={14} />
            <Row gap="none" align="stretch" justify="end" className={styles.tableCellRight}>
              <SkeletonBar width="84px" height={14} />
            </Row>
            <Row gap="none" align="stretch" justify="end" className={styles.tableCellRight}>
              <SkeletonBar width="72px" height={14} />
            </Row>
            <Row gap="none" align="stretch" justify="end" className={styles.tableCellRight}>
              <SkeletonBar width="84px" height={14} />
            </Row>
          </div>
        ))}
      </div>
    </Col>
  </Card>
);
