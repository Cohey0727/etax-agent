import { clsx } from "clsx";
import { LoadingCircle } from "@components/atoms";
import styles from "./LoadingState.css";

export interface LoadingStateProps {
  /** 画面全体を使う（認証確認中など、背面に画面が無い場面）。 */
  fullScreen?: boolean;
  className?: string;
}

/**
 * 読み込み中の表示。中身を模したスケルトンは出さず、
 * 読み込み中であることだけを示す。
 */
export const LoadingState = ({ fullScreen = false, className }: LoadingStateProps) => {
  return (
    <div className={clsx(fullScreen ? styles.fullScreen : styles.root, className)}>
      <LoadingCircle />
    </div>
  );
};
