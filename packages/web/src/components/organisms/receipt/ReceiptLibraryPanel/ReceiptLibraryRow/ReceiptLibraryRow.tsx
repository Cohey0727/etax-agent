import { Button, Col, Row, Select, Text } from "@components/atoms";
import { LedgerTransaction, ReceiptRecord } from "@types";
import { receiptContentUrl } from "@utils";
import styles from "./ReceiptLibraryRow.css";
import { ReceiptHistorySection, ReceiptHistoryState } from "../ReceiptHistorySection";
import { formatReceiptAmount, transactionLabel } from "@utils/receiptDisplay";

export interface ReceiptLibraryRowProps {
  receipt: ReceiptRecord;
  linkedLabel: string | null;
  linking: boolean;
  selectedTransactionId: string;
  ledger: readonly LedgerTransaction[];
  busy: boolean;
  historyOpen: boolean;
  historyState: ReceiptHistoryState | undefined;
  onStartLink: () => void;
  onCancelLink: () => void;
  onSelectTransaction: (transactionId: string) => void;
  onLink: () => void;
  onUnlink: () => void;
  onToggleHistory: () => void;
  onRetryHistory: () => void;
}

export const ReceiptLibraryRow = ({
  receipt,
  linkedLabel,
  linking,
  selectedTransactionId,
  ledger,
  busy,
  historyOpen,
  historyState,
  onStartLink,
  onCancelLink,
  onSelectTransaction,
  onLink,
  onUnlink,
  onToggleHistory,
  onRetryHistory,
}: ReceiptLibraryRowProps) => (
  <Row gap="md" align="start" wrap="always" className={styles.row}>
    <img
      src={receiptContentUrl(receipt.file_id)}
      alt="証憑のサムネイル"
      loading="lazy"
      decoding="async"
      className={styles.thumb}
    />
    <Col gap="sm" className={styles.body}>
      <Text>
        {receipt.extracted
          ? `${receipt.extracted.date ?? "日付なし"} ${receipt.extracted.payee} ${receipt.extracted.description} ${formatReceiptAmount(receipt.extracted.amount)}`
          : "未解析の証憑"}
      </Text>
      {linkedLabel ? (
        <Row gap="sm" align="center" wrap="always">
          <Text variant="muted">紐付け先: {linkedLabel}</Text>
          <Button disabled={busy} disabledReason="処理中です" onClick={onUnlink}>
            紐付けを外す
          </Button>
        </Row>
      ) : linking ? (
        <Row gap="sm" align="center" wrap="always">
          <Select
            aria-label="紐付け先の取引"
            value={selectedTransactionId}
            onChange={(e) => onSelectTransaction(e.target.value)}
          >
            <option value="">紐付け先の取引を選ぶ</option>
            {ledger.map((tx) => (
              <option key={tx.id} value={tx.id}>
                {transactionLabel(tx)}
              </option>
            ))}
          </Select>
          <Button disabled={busy} disabledReason="処理中です" onClick={onLink}>
            紐付ける
          </Button>
          <Button appearance="outline" tone="neutral" size="sm" onClick={onCancelLink}>
            閉じる
          </Button>
        </Row>
      ) : (
        <Row gap="sm" align="center" wrap="always">
          <Button
            appearance="outline"
            tone="neutral"
            size="sm"
            disabled={busy}
            disabledReason="処理中です"
            onClick={onStartLink}
          >
            取引に紐付ける
          </Button>
        </Row>
      )}
      <Row gap="sm" align="center" wrap="always">
        <Button appearance="outline" tone="neutral" size="sm" onClick={onToggleHistory}>
          {historyOpen ? "履歴を閉じる" : "履歴"}
        </Button>
      </Row>
      {historyOpen && <ReceiptHistorySection state={historyState} onRetry={onRetryHistory} />}
    </Col>
  </Row>
);
