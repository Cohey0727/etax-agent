import { clsx } from "clsx";
import { Col, LoadingCircle, Logo } from "@components/atoms";
import styles from "./LoadingState.css";

export interface LoadingStateProps {
  /** 画面全体を使う（認証確認中など、背面に画面が無い場面）。 */
  fullScreen?: boolean;
  className?: string;
}

/**
 * 読み込み中の表示。中身を模したスケルトンは出さず、
 * ブランドアイコンの弾む動きとスピナーで読み込み中であることを示す。
 */
export const LoadingState = ({ fullScreen = false, className }: LoadingStateProps) => {
  return (
    <div className={clsx(fullScreen ? styles.fullScreen : styles.root, className)}>
      <Col gap="md" align="center">
        <div className={styles.mark}>
          <Logo variant="icon" size={72} />
        </div>
        <LoadingCircle />
      </Col>
    </div>
  );
};
