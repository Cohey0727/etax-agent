import { useEffect, useState } from "react";
import { Button, Card, Col, Input, LoadingCircle, Row, Select, Text } from "@components/atoms";
import { AlertBox } from "@components/molecules";
import { LedgerTransaction, ReceiptRecord } from "@types";
import {
  fetchLedgerTransactions,
  fetchReceiptHistory,
  fetchReceipts,
  linkReceipt,
  ReceiptSearchFilter,
  receiptContentUrl,
  unlinkReceipt,
} from "@utils";
import styles from "./ReceiptLibraryPanel.css";
import { ReceiptHistorySection, ReceiptHistoryState } from "./ReceiptHistorySection";
import {
  FilterDraft,
  draftToFilter,
  emptyFilterDraft,
  formatAmount,
  hasFilter,
  parseAmountInput,
  transactionLabel,
} from "./receiptLibraryHelpers";

export interface ReceiptLibraryPanelProps {
  /** 紐付け先の候補を出す対象年 */
  year: number;
}

export const ReceiptLibraryPanel = ({ year }: ReceiptLibraryPanelProps) => {
  const [loaded, setLoaded] = useState(false);
  const [receipts, setReceipts] = useState<ReceiptRecord[] | null>(null);
  const [ledger, setLedger] = useState<LedgerTransaction[]>([]);
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // 紐付け・解除のあとに一覧を取り直す回数。
  const [reloadCount, setReloadCount] = useState(0);
  const [filterDraft, setFilterDraft] = useState<FilterDraft>(emptyFilterDraft);
  const [appliedFilter, setAppliedFilter] = useState<ReceiptSearchFilter>({});
  // 履歴を開いている証憑の ID と、証憑ごとの履歴取得状態。
  const [historyTarget, setHistoryTarget] = useState<number | null>(null);
  const [historyById, setHistoryById] = useState<Record<number, ReceiptHistoryState>>({});

  // 年度を切り替えたら紐付け先の候補を取り直す。先に出した取得の結果が後から
  // 返っても、切り替え後の年度の候補を上書きしないよう捨てる。
  useEffect(() => {
    let cancelled = false;
    void Promise.all([fetchReceipts(appliedFilter), fetchLedgerTransactions(year)]).then(
      ([receiptList, ledgerList]) => {
        if (cancelled) return;
        setReceipts(receiptList);
        setLedger(ledgerList ?? []);
        setLoaded(true);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [year, reloadCount, appliedFilter]);

  const loadHistory = (receiptId: number) => {
    setHistoryById((prev) => ({ ...prev, [receiptId]: { status: "loading" } }));
    void fetchReceiptHistory(receiptId).then((entries) => {
      setHistoryById((prev) => ({
        ...prev,
        [receiptId]:
          entries === null ? { status: "failed" } : { status: "ready", entries },
      }));
    });
  };

  const invalidateHistory = (receiptId: number) => {
    setHistoryById((prev) => {
      if (!(receiptId in prev)) return prev;
      const next = { ...prev };
      delete next[receiptId];
      return next;
    });
    if (historyTarget === receiptId) {
      loadHistory(receiptId);
    }
  };

  const handleLink = async (receipt: ReceiptRecord) => {
    const target = Number(selected[receipt.file_id] ?? "");
    if (!Number.isInteger(target) || target <= 0) {
      setError("紐付け先の取引を選んでください");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await linkReceipt(receipt.file_id, target);
      invalidateHistory(receipt.id);
      setReloadCount((count) => count + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const handleUnlink = async (receipt: ReceiptRecord) => {
    setBusy(true);
    setError(null);
    try {
      await unlinkReceipt(receipt.file_id);
      invalidateHistory(receipt.id);
      setReloadCount((count) => count + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const handleToggleHistory = (receipt: ReceiptRecord) => {
    if (historyTarget === receipt.id) {
      setHistoryTarget(null);
      return;
    }
    setHistoryTarget(receipt.id);
    const existing = historyById[receipt.id];
    if (!existing || existing.status === "failed") {
      loadHistory(receipt.id);
    }
  };

  const linkedLabel = (receipt: ReceiptRecord): string | null => {
    if (receipt.transaction_id === null) return null;
    const tx = ledger.find((t) => t.id === receipt.transaction_id);
    return tx ? transactionLabel(tx) : `取引ID ${receipt.transaction_id}`;
  };

  return (
    <Card>
      <Col gap="sm">
        <Text variant="sectionTitle">証憑の一覧</Text>
        <Text variant="muted">
          解析した領収書画像の一覧です。取引へ紐付けると、帳簿から証憑を辿れるようになります
          （電子帳簿保存法の相互関連性）。
        </Text>
        <Row gap="sm" align="end" wrap>
          <Col gap="sm">
            <Text variant="statLabel">日付（から）</Text>
            <Input
              type="date"
              aria-label="日付（から）"
              value={filterDraft.dateFrom}
              onChange={(e) => setFilterDraft({ ...filterDraft, dateFrom: e.target.value })}
            />
          </Col>
          <Col gap="sm">
            <Text variant="statLabel">日付（まで）</Text>
            <Input
              type="date"
              aria-label="日付（まで）"
              value={filterDraft.dateTo}
              onChange={(e) => setFilterDraft({ ...filterDraft, dateTo: e.target.value })}
            />
          </Col>
          <Col gap="sm">
            <Text variant="statLabel">金額（以上）</Text>
            <Input
              type="number"
              aria-label="金額（以上）"
              value={filterDraft.amountMin ?? ""}
              onChange={(e) =>
                setFilterDraft({ ...filterDraft, amountMin: parseAmountInput(e.target.value) })
              }
            />
          </Col>
          <Col gap="sm">
            <Text variant="statLabel">金額（以下）</Text>
            <Input
              type="number"
              aria-label="金額（以下）"
              value={filterDraft.amountMax ?? ""}
              onChange={(e) =>
                setFilterDraft({ ...filterDraft, amountMax: parseAmountInput(e.target.value) })
              }
            />
          </Col>
          <Col gap="sm">
            <Text variant="statLabel">取引先</Text>
            <Input
              aria-label="取引先"
              value={filterDraft.payee}
              onChange={(e) => setFilterDraft({ ...filterDraft, payee: e.target.value })}
              placeholder="取引先で検索"
            />
          </Col>
          <Button onClick={() => setAppliedFilter(draftToFilter(filterDraft))}>検索</Button>
          <Button
            appearance="outline" tone="neutral"
            onClick={() => {
              setFilterDraft(emptyFilterDraft);
              setAppliedFilter({});
            }}
          >
            クリア
          </Button>
        </Row>
        {error && <AlertBox variant="error">{error}</AlertBox>}
        {!loaded && <LoadingCircle />}
        {loaded && receipts === null && (
          <Text variant="muted">帳簿の保存先に接続できないため、証憑の一覧を表示できません。</Text>
        )}
        {receipts !== null && receipts.length === 0 && (
          <Text variant="muted">
            {hasFilter(appliedFilter)
              ? "検索条件に一致する証憑がありません。"
              : "まだ証憑がありません。上の欄から領収書画像を解析すると、ここに残ります。"}
          </Text>
        )}
        {receipts?.map((receipt) => {
          const linked = linkedLabel(receipt);
          return (
            <Row key={receipt.file_id} gap="md" align="start" wrap className={styles.row}>
              <img
                src={receiptContentUrl(receipt.file_id)}
                alt="証憑のサムネイル"
                className={styles.thumb}
              />
              <Col gap="sm" className={styles.body}>
                <Text>
                  {receipt.extracted
                    ? `${receipt.extracted.date ?? "日付なし"} ${receipt.extracted.payee} ${receipt.extracted.description} ${formatAmount(receipt.extracted.amount)}`
                    : "未解析の証憑"}
                </Text>
                {linked ? (
                  <Row gap="sm" align="center" wrap>
                    <Text variant="muted">紐付け先: {linked}</Text>
                    <Button
                      disabled={busy}
                      disabledReason="処理中です"
                      onClick={() => void handleUnlink(receipt)}
                    >
                      紐付けを外す
                    </Button>
                  </Row>
                ) : (
                  <Row gap="sm" align="center" wrap>
                    <Select
                      aria-label="紐付け先の取引"
                      value={selected[receipt.file_id] ?? ""}
                      onChange={(e) =>
                        setSelected({ ...selected, [receipt.file_id]: e.target.value })
                      }
                    >
                      <option value="">紐付け先の取引を選ぶ</option>
                      {ledger.map((tx) => (
                        <option key={tx.id} value={tx.id}>
                          {transactionLabel(tx)}
                        </option>
                      ))}
                    </Select>
                    <Button
                      disabled={busy}
                      disabledReason="処理中です"
                      onClick={() => void handleLink(receipt)}
                    >
                      紐付ける
                    </Button>
                  </Row>
                )}
                <Row gap="sm" align="center" wrap>
                  <Button
                    appearance="outline" tone="neutral"
                    size="sm"
                    onClick={() => handleToggleHistory(receipt)}
                  >
                    {historyTarget === receipt.id ? "履歴を閉じる" : "履歴"}
                  </Button>
                </Row>
                {historyTarget === receipt.id && (
                  <ReceiptHistorySection
                    state={historyById[receipt.id]}
                    onRetry={() => loadHistory(receipt.id)}
                  />
                )}
              </Col>
            </Row>
          );
        })}
      </Col>
    </Card>
  );
};
