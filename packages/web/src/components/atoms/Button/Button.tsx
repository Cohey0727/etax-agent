import { clsx } from "clsx";
import { ButtonHTMLAttributes } from "react";
import { Row } from "../Row";
import styles from "./Button.css";

/**
 * ボタンの構造。色は持たず、tone の基調色から見た目を導く。
 * - filled: 基調色で塗り、縁も同じ色
 * - outline: 透明地に、基調色から導いた縁と文字
 * - plain: 縁なし、基調色の文字だけ
 */
export type ButtonAppearance = "filled" | "outline" | "plain";

/**
 * ボタンの基調色（テーマの色トークン）。塗り・縁・ホバーの色は
 * すべてこの1色から導かれるため、部位ごとに色がずれることはない。
 */
export type ButtonTone = "accent" | "neutral" | "muted" | "white" | "whiteSubtle" | "danger";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /**
   * ボタンの構造
   * @default "filled"
   */
  appearance?: ButtonAppearance;
  /**
   * 基調色
   * @default "accent"
   */
  tone?: ButtonTone;
  /**
   * 形
   * @default "rect"
   */
  shape?: "rect" | "pill";
  /**
   * 幅いっぱいに広げ、左寄せで並べる（サイドバーのナビ用）
   * @default false
   */
  block?: boolean;
  /**
   * ボタンのサイズ
   * @default "sm"
   */
  size?: "sm" | "md";
  /**
   * 無効になっている理由。disabled の間だけ、ホバー／フォーカスで
   * ツールチップ表示する。無効化するボタンには原則つける。
   */
  disabledReason?: string;
}

export const Button = ({
  appearance = "filled",
  tone = "accent",
  shape = "rect",
  block = false,
  size = "sm",
  className,
  disabled,
  disabledReason,
  children,
  ...props
}: ButtonProps) => {
  const button = (
    <Row
      as="button"
      inline={!block}
      gap="sm"
      align="center"
      justify={block ? "start" : "center"}
      wrap="never"
      className={clsx(
        styles.base,
        styles.tone[tone][appearance],
        styles.size[size],
        shape === "pill" && styles.pill,
        block && styles.block,
        appearance === "filled" && (shape === "pill" || block) && styles.pop,
        className,
      )}
      disabled={disabled}
      {...props}
    >
      {children}
    </Row>
  );
  // 無効なボタン自体はホバーイベントを受け取れないため、ラッパー側で受ける。
  if (disabled && disabledReason) {
    return (
      <Row as="span" inline gap="none" wrap="never" className={styles.tooltipWrap}>
        {button}
        <span className={styles.tooltip} role="tooltip">
          {disabledReason}
        </span>
      </Row>
    );
  }
  return button;
};
