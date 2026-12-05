import { ReactNode, useEffect, useState } from "react";
import { Col, LoadingCircle, Text } from "@components/atoms";
import { Drawer, HistoryTimeline } from "@components/molecules";
import { TransactionHistoryEntry } from "@types";
import { fetchRecentTransactionHistory, fetchTransactionHistory } from "@utils/api";
import { toTransactionTimelineEntry } from "./TransactionHistoryDrawer.utils";

export interface TransactionHistoryDrawerProps {
  onClose: () => void;
  /**
   * 取引を1件に絞るときの取引ID。未指定なら全取引の履歴（削除済みの
   * 取引の履歴も含む）を新しい順に表示する。
   */
  transactionId?: number;
}

type LoadState =
  | { status: "loading" }
  | { status: "unavailable" }
  | { status: "ready"; entries: TransactionHistoryEntry[] };

/**
 * 取引の訂正・削除履歴ビューア（電子帳簿保存法の訂正・削除履歴）。
 * 帳簿ツールバーの「訂正・削除履歴」からは全取引分を、各行の「履歴」
 * からはその取引分だけを開く。
 */
export const TransactionHistoryDrawer = ({
  onClose,
  transactionId,
}: TransactionHistoryDrawerProps) => {
  // 読み込み結果は、どの取引（未指定は全取引）に対するものかと組で持つ。
  // 対象が変わったら新しい結果が届くまで読み込み中として扱う。
  const [loaded, setLoaded] = useState<{
    transactionId: number | undefined;
    state: LoadState;
  } | null>(null);
  const state: LoadState =
    loaded !== null && loaded.transactionId === transactionId
      ? loaded.state
      : { status: "loading" };

  useEffect(() => {
    let cancelled = false;
    const load =
      transactionId !== undefined
        ? fetchTransactionHistory(transactionId)
        : fetchRecentTransactionHistory();
    void load.then((entries) => {
      if (cancelled) return;
      setLoaded({
        transactionId,
        state: entries ? { status: "ready", entries } : { status: "unavailable" },
      });
    });
    return () => {
      cancelled = true;
    };
  }, [transactionId]);

  let content: ReactNode;
  switch (state.status) {
    case "loading":
      content = <LoadingCircle />;
      break;
    case "unavailable":
      content = (
        <Text variant="muted">
          履歴を取得できませんでした。サーバーへの接続を確認してください。
        </Text>
      );
      break;
    case "ready":
      content = (
        <Col gap="md">
          <Text variant="muted">
            取引の登録・訂正・削除の記録です（電子帳簿保存法の訂正・削除履歴）。
            新しい順に表示しています。
          </Text>
          <HistoryTimeline
            entries={state.entries.map(toTransactionTimelineEntry)}
            emptyText="変更履歴はまだありません。"
          />
        </Col>
      );
      break;
    default: {
      const unreachable: never = state;
      content = unreachable;
    }
  }

  return (
    <Drawer
      title={transactionId !== undefined ? "取引の変更履歴" : "訂正・削除履歴"}
      onClose={onClose}
      width="min(640px, 96vw)"
    >
      {content}
    </Drawer>
  );
};
