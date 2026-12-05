import { clsx } from "clsx";
import { InputHTMLAttributes, ReactNode, useId } from "react";
import { Col, Icon, IconName, Input, Row } from "@components/atoms";
import styles from "./FormField.css";

export interface FormFieldProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "size"> {
  /** 項目ラベル。クリックで入力欄にフォーカスする。 */
  label: string;
  /** 入力欄の左端に重ねるアイコン。 */
  icon?: IconName;
  /** 入力欄の右端に重ねる要素（パスワード表示切替など）。 */
  trailing?: ReactNode;
  /** 入力欄の大きさ。lg はログイン画面など単独フォーム用。 @default "md" */
  size?: "md" | "lg";
}

/**
 * FormField — ラベル付きの1行入力欄（molecules）。
 * 左アイコンと右端の要素を入力欄に重ねて置ける。見た目の土台は Input atom。
 */
export const FormField = ({
  label,
  icon,
  trailing,
  size = "md",
  id,
  className,
  ...props
}: FormFieldProps) => {
  const autoId = useId();
  const fieldId = id ?? autoId;
  return (
    <Col gap="sm">
      <label htmlFor={fieldId} className={styles.label}>
        {label}
      </label>
      <div className={styles.field}>
        {icon ? (
          <Row as="span" gap="none" align="stretch" className={styles.icon}>
            <Icon name={icon} size={16} />
          </Row>
        ) : null}
        <Input
          id={fieldId}
          className={clsx(
            styles.input,
            styles.size[size],
            icon && styles.inputWithIcon,
            trailing && styles.inputWithTrailing,
            className,
          )}
          {...props}
        />
        {trailing}
      </div>
    </Col>
  );
};
