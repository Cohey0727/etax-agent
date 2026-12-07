import {
  IncomeType,
  Transaction,
  agricultureToWire,
  balanceSheetToWire,
  freshDeductionState,
  isAgricultureEmpty,
  isBalanceSheetEmpty,
} from "@etax/shared";
import { useEffect, useMemo, useState } from "react";
import { Card, Col, Text } from "@components/atoms";
import { LoadingState } from "@components/molecules";
import { fetchDeductionState } from "@utils";
import { AppView, TrialBalanceResponse } from "@types";
import { fetchTrialBalance } from "@utils";
import { TrialBalanceBalanceSheetSection } from "./TrialBalanceBalanceSheetSection";
import { TrialBalanceMonthlySection } from "./TrialBalanceMonthlySection";
import { TrialBalanceOtherSection } from "./TrialBalanceOtherSection";
import { TrialBalancePlSection } from "./TrialBalancePlSection";

export interface TrialBalancePanelProps {
  transactions: Transaction[];
  year: number;
  onNavigate?: (view: AppView) => void;
}

/**
 * 残高試算表レポート。帳簿の取引から、XTXの青色申告
 * 決算書と一致する損益計算書・月次推移・前年比較を表示する。
 * 集計はサーバー側の決定的な計算（POST /api/calc/trial-balance）に寄せ、
 * 申告種別・貸借対照表・農業所得は申告入力（サーバーの保存値）を渡して
 * 決算書と揃える。
 */
export const TrialBalancePanel = ({ transactions, year, onNavigate }: TrialBalancePanelProps) => {
  // 集計結果は、どの入力（取引・年度）に対するものかと組で持つ。入力が
  // 変わったら、新しい結果が届くまでは読み込み中として扱う。
  const [loaded, setLoaded] = useState<{
    transactions: Transaction[];
    year: number;
    report: TrialBalanceResponse | null;
  } | null>(null);
  const current =
    loaded && loaded.transactions === transactions && loaded.year === year ? loaded : null;
  const report = current?.report ?? null;
  const failed = current !== null && current.report === null;

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      // 申告入力の正はサーバーDB。読み込んでから集計に渡す（読めなければ空の入力）。
      const filing = (await fetchDeductionState(year)) ?? freshDeductionState();
      if (cancelled) return;
      try {
        const result = await fetchTrialBalance({
          transactions,
          year,
          filing_type: filing.filingType,
          real_estate_business_scale: filing.realEstateBusinessScale,
          balance_sheet:
            filing.balanceSheet && !isBalanceSheetEmpty(filing.balanceSheet)
              ? balanceSheetToWire(filing.balanceSheet)
              : undefined,
          agriculture: isAgricultureEmpty(filing.agriculture)
            ? undefined
            : agricultureToWire(filing.agriculture),
        });
        if (!cancelled) setLoaded({ transactions, year, report: result });
      } catch {
        if (!cancelled) setLoaded({ transactions, year, report: null });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [transactions, year]);

  const hasTransactions = useMemo(
    () => transactions.some((t) => t.year === year),
    [transactions, year],
  );

  // 科目から帳簿へドリルダウンする。帳簿はマウント時にURLクエリから
  // 初期フィルターを読むため、遷移前にクエリ付きの帳簿のURLを履歴に積む
  // （試算表の履歴は残り、「戻る」で試算表へ戻れる。AppPage のURL同期は
  // パスが一致すれば何もしないのでクエリは保持される）。
  const handleDrillDown = (incomeType: IncomeType, categories: string[]) => {
    const params = new URLSearchParams();
    params.set("filters", "year,category,incomeType");
    params.set("year", String(year));
    for (const category of categories) params.append("cat", category);
    params.append("itype", incomeType);
    window.history.pushState(null, "", `/ledger?${params.toString()}`);
    onNavigate?.(AppView.Ledger);
  };

  if (failed) {
    return (
      <Card>
        <Text variant="muted">試算表を取得できませんでした。時間をおいて再度開いてください。</Text>
      </Card>
    );
  }
  if (!report) return <LoadingState />;
  if (!hasTransactions) {
    return (
      <Card>
        <Col gap="sm">
          <Text variant="statLabel">残高試算表</Text>
          <Text variant="muted">
            {year}
            年の取引はまだありません。帳簿に取引が入ると、ここに決算書と一致する試算表が表示されます。
          </Text>
        </Col>
      </Card>
    );
  }
  return (
    <Col gap="md">
      <TrialBalancePlSection
        title="事業所得（損益計算書）"
        year={year}
        incomeType="business"
        current={report.business}
        previous={report.previous.business}
        onDrillDown={handleDrillDown}
      />
      <TrialBalancePlSection
        title="不動産所得（損益計算書）"
        year={year}
        incomeType="real_estate"
        current={report.real_estate}
        previous={report.previous.real_estate}
        onDrillDown={handleDrillDown}
      />
      <TrialBalanceOtherSection
        current={report.other}
        previous={report.previous.other}
        onDrillDown={handleDrillDown}
      />
      <TrialBalanceMonthlySection
        year={year}
        current={report.monthly}
        previous={report.previous.monthly}
      />
      {report.balance_sheet ? (
        <TrialBalanceBalanceSheetSection balanceSheet={report.balance_sheet} />
      ) : null}
    </Col>
  );
};
