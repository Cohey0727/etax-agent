import { CategoryBreakdown } from "@etax/shared";
import { Col, Row, Text } from "@components/atoms";
import { formatCompactYen, formatYen } from "@utils";
import styles from "./BreakdownColumn.css";

export interface BreakdownColumnProps {
  title: string;
  breakdown: CategoryBreakdown;
}

export const BreakdownColumn = ({ title, breakdown }: BreakdownColumnProps) => {
  const { rows, total, slices: arcs } = breakdown;

  return (
    <Col gap="sm">
      <Text variant="statLabel">{title}</Text>
      {rows.length === 0 ? (
        <Text variant="muted">なし</Text>
      ) : (
        <>
          <Row gap="none" justify="center" className={styles.chartWrap}>
            <svg className={styles.donut} viewBox="0 0 120 120" role="img" aria-label={title}>
              <g transform="rotate(-90 60 60)">
                {arcs.map((arc) => (
                  <circle
                    key={arc.key}
                    className={
                      arc.colorIndex === null
                        ? styles.sliceOther
                        : styles.slicePalette[arc.colorIndex]
                    }
                    cx="60"
                    cy="60"
                    r="46"
                    pathLength={100}
                    strokeDasharray={`${Math.max(arc.share - (arcs.length > 1 ? 0.7 : 0), 0.4)} ${
                      100 - arc.share
                    }`}
                    strokeDashoffset={-arc.start}
                  />
                ))}
              </g>
              <text className={styles.centerLabel} x="60" y="56">
                合計
              </text>
              <text className={styles.centerValue} x="60" y="74">
                {formatCompactYen(total)}
              </text>
            </svg>
          </Row>
          {arcs.map((arc) => (
            <Row key={arc.key} gap="sm" align="center">
              <span
                className={
                  arc.colorIndex === null
                    ? styles.swatchOther
                    : styles.swatchPalette[arc.colorIndex]
                }
              />
              <Text className={styles.rowName}>{arc.category}</Text>
              <Text className={styles.rowAmount}>{formatYen(arc.amount)}</Text>
              <Text variant="muted" className={styles.rowShare}>
                {Math.round(arc.share)}%
              </Text>
            </Row>
          ))}
        </>
      )}
    </Col>
  );
};
