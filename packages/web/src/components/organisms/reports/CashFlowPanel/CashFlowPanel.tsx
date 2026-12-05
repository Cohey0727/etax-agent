import { yearMonthLabel } from "@etax/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button, Card, Col, Input, Row, Text } from "@components/atoms";
import { AlertBox } from "@components/molecules";
import { CashFlowReport } from "@types";
import { fetchCashFlowReport, formatYen } from "@utils";
import { ReportSkeleton } from "../ReportSkeleton";
import { CashFlowBalanceChart } from "./CashFlowBalanceChart";
import styles from "./CashFlowPanel.css";
import { CashFlowMonthlyTable } from "./CashFlowMonthlyTable";
import { CashFlowUpcomingSection } from "./CashFlowUpcomingSection";

/**
 * 資金繰りレポート。帳簿の取引実績と、未入金の請求書が
 * 支払期日どおりに入金される前提の試算で、月次の将来残高を表示する。
 * 集計はサーバー側の決定的な計算（GET /api/cash-flow）に寄せ、REST /
 * MCP と同じ結果を表示する。期首残高は表示窓の開始月初時点の残高で、
 * 入力すると残高の試算に反映される（保存はしない表示用の値）。
 * 取得に失敗しても入力欄は残し、「反映」で取り直せるようにする。
 */
export const CashFlowPanel = () => {
  const [report, setReport] = useState<CashFlowReport | null>(null);
  const [failed, setFailed] = useState(false);
  const [openingBalanceDraft, setOpeningBalanceDraft] = useState<number | null>(0);
  // 最後に出した取得の番号。先に出した取得の応答が後から届いても反映しない。
  const latestRequestRef = useRef(0);

  const load = useCallback((openingBalance: number) => {
    const request = ++latestRequestRef.current;
    return fetchCashFlowReport({ opening_balance: openingBalance }).then(
      (result) => {
        if (request !== latestRequestRef.current) return;
        setReport(result);
        setFailed(false);
      },
      () => {
        if (request === latestRequestRef.current) setFailed(true);
      },
    );
  }, []);

  useEffect(() => {
    void load(0);
  }, [load]);

  const handleApplyOpeningBalance = () => {
    const value = openingBalanceDraft ?? 0;
    if (Number.isInteger(value)) {
      void load(value);
    }
  };

  if (!report && !failed) return <ReportSkeleton />;
  const hasData =
    report !== null &&
    (report.months.some((m) => m.actual_inflow !== 0 || m.actual_outflow !== 0) ||
      report.upcoming_receipts.length > 0 ||
      report.undated_receipts.length > 0);
  return (
    <Col gap="md">
      {failed ? (
        <AlertBox variant="error">
          資金繰りレポートを取得できませんでした。時間をおいて再度開いてください。
        </AlertBox>
      ) : null}
      <Card>
        <Col gap="sm">
          <Text variant="statLabel">資金繰りレポート</Text>
          {report ? (
            <Text variant="muted">
              登録済みの取引実績と未入金の請求書に基づく試算です。
              {yearMonthLabel(report.from_month)}から{yearMonthLabel(report.to_month)}
              までを表示しています。 最終月の月末残高（試算）は{" "}
              {formatYen(report.projected_closing_balance)} です。
            </Text>
          ) : null}
          <Row gap="sm">
            <Text variant="caption">期首残高（円）</Text>
            <Input
              className={styles.openingBalanceInput}
              type="number"
              aria-label="期首残高（円）"
              value={openingBalanceDraft ?? ""}
              onChange={(event) =>
                setOpeningBalanceDraft(
                  Number.isNaN(event.target.valueAsNumber) ? null : event.target.valueAsNumber,
                )
              }
            />
            <Button
              appearance="plain"
              tone="muted"
              shape="pill"
              onClick={handleApplyOpeningBalance}
            >
              反映
            </Button>
          </Row>
        </Col>
      </Card>
      {report === null ? null : hasData ? (
        <>
          <CashFlowMonthlyTable months={report.months} openingBalance={report.opening_balance} />
          <CashFlowBalanceChart months={report.months} />
          <CashFlowUpcomingSection
            upcoming={report.upcoming_receipts}
            undated={report.undated_receipts}
            overdueAmount={report.overdue_amount}
          />
        </>
      ) : (
        <Card>
          <Text variant="muted">
            取引も未入金の請求書もまだありません。帳簿に取引が入り、請求書を発行すると、
            ここに資金繰りの試算が表示されます。
          </Text>
        </Card>
      )}
    </Col>
  );
};
