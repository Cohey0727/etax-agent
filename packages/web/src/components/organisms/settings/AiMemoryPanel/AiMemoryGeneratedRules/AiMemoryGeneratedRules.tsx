import { clsx } from "clsx";
import { Col, Row, Text } from "@components/atoms";
import { RegexRulesInfo } from "@types";
import styles from "./AiMemoryGeneratedRules.css";

export interface AiMemoryGeneratedRulesProps {
  rules: RegexRulesInfo["generatedRules"];
}

/** 自動生成ルールの一覧（カスタムルール使用中の参考表示）。 */
export const AiMemoryGeneratedRules = ({ rules }: AiMemoryGeneratedRulesProps) => (
  <Col gap="sm">
    <Text variant="statLabel">自動生成ルール（参考・現在は未使用）</Text>
    <div>
      {rules.map((rule) => (
        <Row
          key={rule.pattern}
          gap="md"
          align="center"
          justify="spaceBetween"
          className={styles.recordRow}
        >
          <Text className={clsx(styles.recordMain, styles.mono)}>{rule.pattern}</Text>
          <Text variant="muted" className={styles.recordSide}>
            → {rule.category}
          </Text>
        </Row>
      ))}
    </div>
  </Col>
);
