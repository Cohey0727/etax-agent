import { Button, Col, LoadingCircle, Row, Text } from "@components/atoms";
import { formatHistoryDateTime } from "@utils/historyChanges";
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

/** 証憑1件の変更履歴（読み込み中・取得失敗・一覧）。 */
export const ReceiptHistorySection = ({
  state = { status: "loading" },
  onRetry,
}: ReceiptHistorySectionProps) => {
  switch (state.status) {
    case "loading":
      return <LoadingCircle />;
    case "failed":
      return (
        <Row gap="sm" align="center" wrap="always">
          <Text variant="muted">履歴を取得できませんでした。</Text>
          <Button appearance="outline" tone="neutral" size="sm" onClick={onRetry}>
            再試行
          </Button>
        </Row>
      );
    case "ready":
      return (
        <Col gap="sm">
          {state.entries.length === 0 ? (
            <Text variant="muted">履歴はまだありません。</Text>
          ) : (
            state.entries.map((entry) => (
              <Text key={entry.id} variant="muted">
                {historyActionLabels[entry.action] ?? entry.action}{" "}
                {formatHistoryDateTime(entry.created_at)} {historySummary(entry)}
              </Text>
            ))
          )}
        </Col>
      );
    default: {
      const unreachable: never = state;
      return unreachable;
    }
  }
};
