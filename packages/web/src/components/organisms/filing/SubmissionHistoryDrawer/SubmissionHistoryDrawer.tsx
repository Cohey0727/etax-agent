import { ReactNode, useEffect, useState } from "react";
import { Col, LoadingCircle, Text } from "@components/atoms";
import { Drawer, HistoryTimeline } from "@components/molecules";
import { FilingSubmissionHistoryEntry, FilingSubmissionKind } from "@types";
import { fetchFilingSubmissionHistory } from "@utils/api";
import { toSubmissionTimelineEntry } from "./SubmissionHistoryDrawer.utils";

export interface SubmissionHistoryDrawerProps {
  onClose: () => void;
  /** 対象年。履歴は年度単位で取得し、税目で絞って表示する。 */
  year: number;
  /** 税目（所得税 / 消費税）。 */
  kind: FilingSubmissionKind;
}

type LoadState =
  | { status: "loading" }
  | { status: "unavailable" }
  | { status: "ready"; entries: FilingSubmissionHistoryEntry[] };

const kindLabels: Record<FilingSubmissionKind, string> = {
  income: "所得税",
  consumption: "消費税",
};

/**
 * 提出の記録の変更履歴ビューア。提出の記録パネルの「変更履歴」から開き、
 * その税目分の登録・更新・削除を時系列で表示する。
 */
export const SubmissionHistoryDrawer = ({ onClose, year, kind }: SubmissionHistoryDrawerProps) => {
  // 読み込み結果は、どの年分・税目に対するものかと組で持つ。対象が変わったら
  // 新しい結果が届くまで読み込み中として扱う。
  const [loaded, setLoaded] = useState<{
    year: number;
    kind: FilingSubmissionKind;
    state: LoadState;
  } | null>(null);
  const state: LoadState =
    loaded?.year === year && loaded.kind === kind ? loaded.state : { status: "loading" };

  useEffect(() => {
    let cancelled = false;
    void fetchFilingSubmissionHistory(year).then((entries) => {
      if (cancelled) return;
      setLoaded({
        year,
        kind,
        state: entries
          ? { status: "ready", entries: entries.filter((entry) => entry.kind === kind) }
          : { status: "unavailable" },
      });
    });
    return () => {
      cancelled = true;
    };
  }, [year, kind]);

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
            提出の記録の登録・更新・削除の記録です。新しい順に表示しています。
          </Text>
          <HistoryTimeline
            entries={state.entries.map(toSubmissionTimelineEntry)}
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
      title={`提出の記録の変更履歴（${kindLabels[kind]}）`}
      onClose={onClose}
      width="min(640px, 96vw)"
    >
      {content}
    </Drawer>
  );
};
