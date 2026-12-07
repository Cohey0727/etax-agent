import { clsx } from "clsx";
import styles from "./LoadingState.css";
import { SorobanMark } from "./SorobanMark";

export interface LoadingStateProps {
  /** 画面全体を使う（認証確認中など、背面に画面が無い場面）。 */
  fullScreen?: boolean;
  className?: string;
}

/**
 * 読み込み中の表示。中身を模したスケルトンは出さず、
 * ロゴと同じ珠のそろばんをはじくアニメーションで読み込み中であることを示す。
 */
export const LoadingState = ({ fullScreen = false, className }: LoadingStateProps) => {
  return (
    <div
      className={clsx(fullScreen ? styles.fullScreen : styles.root, className)}
      role="status"
      aria-label="読み込み中"
    >
      <div className={styles.mark}>
        <SorobanMark />
      </div>
    </div>
  );
};
