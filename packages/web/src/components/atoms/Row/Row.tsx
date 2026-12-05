import { clsx } from "clsx";
import { AllHTMLAttributes, ElementType, ReactNode, Ref } from "react";
import styles from "./Row.css";

/** 並べる要素のタグ。行内・ラベル・セクション・ボタン・リンクでも同じ並べ方を使えるようにする。 */
type RowTag = "div" | "span" | "label" | "section" | "button" | "a";

export interface RowProps extends Omit<AllHTMLAttributes<HTMLElement>, "wrap"> {
  /** 描画するタグ @default "div" */
  as?: RowTag;
  /** 行内に置く（inline-flex）。文中やボタンの並びに混ぜる部品で使う。 @default false */
  inline?: boolean;
  /** 子要素間の間隔 @default "md" */
  gap?: "none" | "xs" | "sm" | "md" | "lg";
  /** 交差軸（縦）の揃え @default "stretch" */
  align?: "start" | "center" | "end" | "stretch";
  /** 主軸（横）の揃え @default "start" */
  justify?: "start" | "center" | "end" | "spaceBetween";
  /**
   * 折り返し。narrow は狭い画面でだけ折り返す（潰れ・はみ出し防止）。
   * @default "narrow"
   */
  wrap?: "narrow" | "always" | "never";
  children?: ReactNode;
  ref?: Ref<HTMLElement>;
}

export const Row = ({
  as = "div",
  inline = false,
  gap = "md",
  align = "stretch",
  justify = "start",
  wrap = "narrow",
  className,
  children,
  ...props
}: RowProps) => {
  const Tag = as as ElementType;
  return (
    <Tag
      className={clsx(
        styles.root,
        inline && styles.inline,
        styles.gap[gap],
        styles.align[align],
        styles.justify[justify],
        styles.wrap[wrap],
        className,
      )}
      {...props}
    >
      {children}
    </Tag>
  );
};
