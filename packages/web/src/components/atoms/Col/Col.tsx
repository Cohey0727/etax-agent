import { clsx } from "clsx";
import { AllHTMLAttributes, ElementType, ReactNode, Ref } from "react";
import styles from "./Col.css";

/** 並べる要素のタグ。行内・ラベル・セクション・ボタン・リンクでも同じ並べ方を使えるようにする。 */
type ColTag = "div" | "span" | "label" | "section" | "button" | "a";

export interface ColProps extends Omit<AllHTMLAttributes<HTMLElement>, "wrap"> {
  /** 描画するタグ @default "div" */
  as?: ColTag;
  /** 子要素間の間隔 @default "md" */
  gap?: "none" | "xs" | "sm" | "md" | "lg";
  /** 交差軸（横）の揃え @default "stretch" */
  align?: "start" | "center" | "end" | "stretch";
  /** 主軸（縦）の揃え @default "start" */
  justify?: "start" | "center" | "end" | "spaceBetween";
  /** 折り返し @default false */
  wrap?: boolean;
  children?: ReactNode;
  ref?: Ref<HTMLElement>;
}

export const Col = ({
  as = "div",
  gap = "md",
  align = "stretch",
  justify = "start",
  wrap = false,
  className,
  children,
  ...props
}: ColProps) => {
  const Tag = as as ElementType;
  return (
    <Tag
      className={clsx(
        styles.root,
        styles.gap[gap],
        styles.align[align],
        styles.justify[justify],
        wrap && styles.wrap,
        className,
      )}
      {...props}
    >
      {children}
    </Tag>
  );
};
