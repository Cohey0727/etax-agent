import { Card, Col, Row, Text } from "@components/atoms";
import styles from "./SettingsAboutCard.css";

const infoRows: readonly { label: string; value: string }[] = [
  { label: "アプリ", value: "eTaxAgent — 確定申告 準備ツール" },
  {
    label: "サービスの役割",
    value: "税務のルールに基づく計算エンジンと帳簿の提供（推論はあなたのAIエージェントが担います）",
  },
  { label: "データの保存先", value: "このブラウザとサーバー（帳簿・学習履歴）" },
  { label: "申告の提出", value: "e-Tax での最終提出は納税者本人が行います" },
];

/** アプリについて（役割・保存先・提出の扱い）。 */
export const SettingsAboutCard = () => (
  <Card>
    <Col gap="md">
      <Text variant="sectionTitle">アプリについて</Text>
      <div>
        {infoRows.map((row) => (
          <Row key={row.label} gap="md" justify="spaceBetween" className={styles.infoRow}>
            <Text variant="statLabel">{row.label}</Text>
            <Text variant="body">{row.value}</Text>
          </Row>
        ))}
      </div>
    </Col>
  </Card>
);
