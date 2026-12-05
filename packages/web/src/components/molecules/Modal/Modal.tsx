import { ReactNode, useEffect, useId } from "react";
import { createPortal } from "react-dom";
import { Button, Col, Icon, Row, Text } from "@components/atoms";
import styles from "./Modal.css";

export interface ModalProps {
  /** ヘッダーに出す見出し。 */
  title?: ReactNode;
  /** 背景クリック・Esc・閉じるボタンで呼ばれる。 */
  onClose: () => void;
  children?: ReactNode;
}

/**
 * 中央にバウンスして現れる共通モーダル。開くかどうかは呼び出し元が描くかどうかで決める。
 * 背景クリックと Esc で閉じる。開いている間は背面のスクロールを止める。
 */
export const Modal = ({ title, onClose, children }: ModalProps) => {
  const titleId = useId();
  // Esc で閉じ、開いている間だけ背面スクロールを固定する。
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  // 祖先の transform があると position: fixed がずれるため body 直下へ描く（Drawer と同じ）。
  return createPortal(
    <Row gap="none" align="center" justify="center" className={styles.root}>
      <div className={styles.overlay} onClick={onClose} aria-hidden="true" />
      <Col
        gap="none"
        className={styles.panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
      >
        <Row gap="md" align="center" justify="spaceBetween" className={styles.header}>
          <div id={titleId} className={styles.title}>
            {typeof title === "string" ? <Text variant="sectionTitle">{title}</Text> : title}
          </div>
          <Button
            appearance="outline"
            tone="neutral"
            size="sm"
            onClick={onClose}
            aria-label="閉じる"
          >
            <Icon name="close" size={16} />
          </Button>
        </Row>
        <div className={styles.body}>{children}</div>
      </Col>
    </Row>,
    document.body,
  );
};
