import { Col, Icon, Row, useMediaQuery } from "@components/atoms";
import styles from "./McpSetupPaging.css";

export interface McpSetupPagingProps {
  slide: number;
  pageCount: number;
  /** 次のページへ進めないとき true（最後のページ）。 */
  nextDisabled: boolean;
  onGoTo: (slide: number) => void;
}

/**
 * 導入スライドのページング。左右両端の帯（狭い画面では下部の丸ボタン）と、
 * 狭い画面でだけ出す現在位置のドット。
 */
export const McpSetupPaging = ({ slide, pageCount, nextDisabled, onGoTo }: McpSetupPagingProps) => {
  const showPageDots = !useMediaQuery("sm");
  return (
    <>
      <Col
        as="button"
        gap="lg"
        align="center"
        justify="center"
        type="button"
        className={styles.railPrev}
        onClick={() => onGoTo(slide - 1)}
        disabled={slide === 0}
        aria-label="前のページ"
      >
        <Row as="span" gap="none" align="stretch" className={styles.chevronPrev}>
          <Icon name="chevronDown" size={22} />
        </Row>
      </Col>
      <Col
        as="button"
        gap="lg"
        align="center"
        justify="center"
        type="button"
        className={styles.railNext}
        onClick={() => onGoTo(slide + 1)}
        disabled={nextDisabled}
        aria-label="次のページ"
      >
        <Row as="span" gap="none" align="stretch" className={styles.chevronNext}>
          <Icon name="chevronDown" size={22} />
        </Row>
      </Col>
      {showPageDots && (
        <Row gap="sm" align="center" className={styles.pageDots} aria-hidden="true">
          {Array.from({ length: pageCount }, (_, index) => (
            <span key={index} className={index === slide ? styles.pageDotActive : styles.pageDot} />
          ))}
        </Row>
      )}
    </>
  );
};
