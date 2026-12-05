import { clsx } from "clsx";
import { Card, Col, Row } from "@components/atoms";
import styles from "./LedgerSkeleton.css";

/** 読み込み中に出す、実際のレイアウトと同じ形のスケルトン。 */
export const LedgerSkeleton = () => {
  return (
    <Col gap="lg" aria-busy="true" aria-label="帳簿を読み込んでいます">
      <Col gap="md">
        <Row gap="md" align="center" justify="spaceBetween">
          <div className={clsx(styles.skeleton, styles.skeletonTitle)} />
          <div className={clsx(styles.skeleton, styles.skeletonButton)} />
        </Row>
        <div className={styles.statGrid}>
          {[0, 1, 2, 3].map((i) => (
            <Card key={i}>
              <Col gap="sm">
                <div className={clsx(styles.skeleton, styles.skeletonLabel)} />
                <div className={clsx(styles.skeleton, styles.skeletonValue)} />
              </Col>
            </Card>
          ))}
        </div>
        <div className={clsx(styles.skeleton, styles.skeletonSearch)} />
        <Card>
          <Col gap="sm">
            {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
              <div key={i} className={clsx(styles.skeleton, styles.skeletonRow)} />
            ))}
          </Col>
        </Card>
      </Col>
    </Col>
  );
};
