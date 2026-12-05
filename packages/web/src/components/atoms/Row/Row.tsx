import { clsx } from "clsx";
import { ElementType, HTMLAttributes, ReactNode, Ref } from "react";
import styles from "./Row.css";

/** 並べる要素のタグ。行内（span）・ラベル・セクションの中でも同じ並べ方を使えるようにする。 */
type RowTag = "div" | "span" | "label" | "section";

export interface RowProps extends HTMLAttributes<HTMLElement> {
  /** 描画するタグ @default "div" */
  as?: RowTag;
  /** 子要素間の間隔 @default "md" */
  gap?: "none" | "xs" | "sm" | "md" | "lg";
  /** 交差軸（縦）の揃え @default "stretch" */
  align?: "start" | "center" | "end" | "stretch";
  /** 主軸（横）の揃え @default "start" */
  justify?: "start" | "center" | "end" | "spaceBetween";
  /** 折り返し @default false */
  wrap?: boolean;
  children?: ReactNode;
  ref?: Ref<HTMLElement>;
}

export const Row = ({
  as = "div",
  gap = "md",
  align = "stretch",
  justify = "start",
  wrap = false,
  className,
  children,
  ...props
}: RowProps) => {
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
