import { useEffect, useMemo, useState } from "react";
import { Button, Card, Col, Input, LoadingCircle, Row, Text } from "@components/atoms";
import { AlertBox } from "@components/molecules";
import { LedgerTransaction, ReceiptRecord } from "@types";
import {
  fetchLedgerTransactions,
  fetchReceiptHistory,
  fetchReceipts,
  linkReceipt,
  ReceiptSearchFilter,
  unlinkReceipt,
} from "@utils";
import { ReceiptHistoryState } from "./ReceiptHistorySection";
import { ReceiptLibraryRow } from "./ReceiptLibraryRow";
import { transactionLabel } from "@utils/receiptDisplay";
import {
  FilterDraft,
  draftToFilter,
  emptyFilterDraft,
  hasFilter,
  parseAmountInput,
} from "./ReceiptLibraryPanel.utils";

const RECEIPTS_PAGE_SIZE = 20;

export interface ReceiptLibraryPanelProps {
  /** 紐付け先の候補を出す対象年 */
  year: number;
}

export const ReceiptLibraryPanel = ({ year }: ReceiptLibraryPanelProps) => {
  const [loaded, setLoaded] = useState(false);
  const [receipts, setReceipts] = useState<ReceiptRecord[] | null>(null);
  const [ledger, setLedger] = useState<LedgerTransaction[]>([]);
  const [selected, setSelected] = useState<Record<string, string>>({});
  // 取引選択ドロップダウンを開いている証憑（全行に全取引分の option を同時描画しない）。
  const [linkingFileId, setLinkingFileId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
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
        [receiptId]: entries === null ? { status: "failed" } : { status: "ready", entries },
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
      setLinkingFileId((current) => (current === receipt.file_id ? null : current));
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

  const ledgerById = useMemo(() => new Map(ledger.map((tx) => [tx.id, tx] as const)), [ledger]);

  const linkedLabel = (receipt: ReceiptRecord): string | null => {
    if (receipt.transaction_id === null) return null;
    const tx = ledgerById.get(receipt.transaction_id);
    return tx ? transactionLabel(tx) : `取引ID ${receipt.transaction_id}`;
  };

  const totalReceipts = receipts?.length ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalReceipts / RECEIPTS_PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const visibleReceipts = useMemo(
    () =>
      receipts
        ? receipts.slice((currentPage - 1) * RECEIPTS_PAGE_SIZE, currentPage * RECEIPTS_PAGE_SIZE)
        : null,
    [receipts, currentPage],
  );

  return (
    <Card>
      <Col gap="sm">
        <Text variant="sectionTitle">証憑の一覧</Text>
        <Text variant="muted">
          解析した領収書画像の一覧です。取引へ紐付けると、帳簿から証憑を辿れるようになります
          （電子帳簿保存法の相互関連性）。
        </Text>
        <Row gap="sm" align="end" wrap="always">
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
          <Button
            onClick={() => {
              setPage(1);
              setAppliedFilter(draftToFilter(filterDraft));
            }}
          >
            検索
          </Button>
          <Button
            appearance="outline"
            tone="neutral"
            onClick={() => {
              setPage(1);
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
        {visibleReceipts?.map((receipt) => (
          <ReceiptLibraryRow
            key={receipt.file_id}
            receipt={receipt}
            linkedLabel={linkedLabel(receipt)}
            linking={linkingFileId === receipt.file_id}
            selectedTransactionId={selected[receipt.file_id] ?? ""}
            ledger={ledger}
            busy={busy}
            historyOpen={historyTarget === receipt.id}
            historyState={historyById[receipt.id]}
            onStartLink={() => setLinkingFileId(receipt.file_id)}
            onCancelLink={() => setLinkingFileId(null)}
            onSelectTransaction={(value) =>
              setSelected((prev) => ({ ...prev, [receipt.file_id]: value }))
            }
            onLink={() => void handleLink(receipt)}
            onUnlink={() => void handleUnlink(receipt)}
            onToggleHistory={() => handleToggleHistory(receipt)}
            onRetryHistory={() => loadHistory(receipt.id)}
          />
        ))}
        {totalPages > 1 && (
          <Row gap="sm" align="center" justify="spaceBetween">
            <Text variant="muted">
              全{totalReceipts}件（{currentPage} / {totalPages}ページ）
            </Text>
            <Row gap="sm" align="center">
              <Button
                appearance="outline"
                tone="neutral"
                size="sm"
                disabled={currentPage <= 1}
                disabledReason="最初のページです"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                前へ
              </Button>
              <Button
                appearance="outline"
                tone="neutral"
                size="sm"
                disabled={currentPage >= totalPages}
                disabledReason="最後のページです"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                次へ
              </Button>
            </Row>
          </Row>
        )}
      </Col>
    </Card>
  );
};
