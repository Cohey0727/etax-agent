import { Button, Col, LoadingCircle, Row, Text } from "@components/atoms";
import { formatHistoryDateTime } from "@components/molecules/HistoryTimeline";
import { ReceiptHistoryEntry } from "@types";
import { historyActionLabels, historySummary } from "./ReceiptHistorySection.utils";

export type ReceiptHistoryState =
  | { status: "loading" }
  | { status: "failed" }
  | { status: "ready"; entries: ReceiptHistoryEntry[] };

export interface ReceiptHistorySectionProps {
  state: ReceiptHistoryState | undefined;
  onRetry: () => void;
}

export const ReceiptHistorySection = ({ state, onRetry }: ReceiptHistorySectionProps) => (
  <Col gap="sm">
    {(!state || state.status === "loading") && <LoadingCircle />}
    {state?.status === "failed" && (
      <Row gap="sm" align="center" wrap>
        <Text variant="muted">履歴を取得できませんでした。</Text>
        <Button appearance="outline" tone="neutral" size="sm" onClick={onRetry}>
          再試行
        </Button>
      </Row>
    )}
    {state?.status === "ready" && state.entries.length === 0 && (
      <Text variant="muted">履歴はまだありません。</Text>
    )}
    {state?.status === "ready" &&
      state.entries.map((entry) => (
        <Text key={entry.id} variant="muted">
          {historyActionLabels[entry.action] ?? entry.action}{" "}
          {formatHistoryDateTime(entry.created_at)} {historySummary(entry)}
        </Text>
      ))}
  </Col>
);
