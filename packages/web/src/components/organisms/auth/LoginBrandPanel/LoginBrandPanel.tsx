import { clsx } from "clsx";
import { Col, Icon, Logo, Row, Text, useMediaQuery } from "@components/atoms";
import { WorkflowSteps } from "@components/organisms/auth/WorkflowSteps";
import styles from "./LoginBrandPanel.css";

// 価値訴求。実装済みの事実の範囲で書く（実績数値などの誇大表示はしない）。
const valueProps: readonly string[] = [
  "明細の取込から申告データ（XTX）の生成までを備えます",
  "MCP 連携で、Claude Code など外部の AI エージェントからそのまま操作できます",
  "計算は決定的エンジン。何度でも同じ結果を再現できます",
];

const riseDelays = [
  styles.riseDelay0,
  styles.riseDelay1,
  styles.riseDelay2,
  styles.riseDelay3,
  styles.riseDelay4,
] as const;

/**
 * LoginBrandPanel — ログイン画面の左側ブランドパネル（organisms/auth）。
 * 主役のコピーは LP と同じ「用意したのは、ルールと箱だけです」。
 * ルール（決定的な計算エンジン）と箱（帳簿・API / MCP）を用意し、推論は
 * 利用者の AI が担うという線引きを、流れ（WorkflowSteps）と注記で伝える。
 */
export const LoginBrandPanel = () => {
  // 狭い画面ではブランドを上に積むため、価値訴求と流れの図は描かずに高さを抑える。
  const isWide = useMediaQuery("lg");
  return (
    <Row as="section" gap="none" align="stretch" className={styles.root}>
      <div className={styles.grid} aria-hidden="true" />
      <div className={styles.glowTop} aria-hidden="true" />
      <div className={styles.glowBottom} aria-hidden="true" />
      <Col gap="lg" justify="center" className={styles.content}>
        <Row gap="sm" align="center" className={clsx(styles.rise, riseDelays[0])}>
          <Row gap="none" align="center" justify="center" className={styles.brandMark}>
            <Logo variant="icon" size={40} />
          </Row>
          <Col gap="none">
            <Text variant="sectionTitle" className={styles.brandTitle}>
              eTaxAgent
            </Text>
            <Text variant="caption" className={styles.brandCaption}>
              確定申告丸投げ
            </Text>
          </Col>
        </Row>

        <Col gap="md" className={clsx(styles.rise, riseDelays[1])}>
          <Text variant="hero" className={styles.headline}>
            用意したのは、<span className={styles.headlineAccent}>ルール</span>と
            <span className={styles.headlineAccent}>箱</span>だけです。
          </Text>
          <Text className={styles.lead}>
            税務のルールに基づく決定的な税額計算と、帳簿と、AIエージェントが操作するための API /
            MCP。推論は、あなたのAIが担います。あなたは確認と最終判断だけ。
          </Text>
        </Col>

        {isWide && (
          <Col gap="sm" className={clsx(styles.rise, riseDelays[2])}>
            {valueProps.map((valueProp) => (
              <Row key={valueProp} gap="sm" align="start">
                <Row
                  as="span"
                  gap="none"
                  align="center"
                  justify="center"
                  className={styles.valueIcon}
                >
                  <Icon name="check" size={13} />
                </Row>
                <Text className={styles.valueText}>{valueProp}</Text>
              </Row>
            ))}
          </Col>
        )}

        {isWide && (
          <div className={clsx(styles.rise, riseDelays[3])}>
            <WorkflowSteps />
          </div>
        )}

        <Text variant="caption" className={clsx(styles.note, styles.rise, riseDelays[4])}>
          申告内容の最終確認と e-Tax への提出は、ご本人による操作です。
        </Text>
      </Col>
    </Row>
  );
};
