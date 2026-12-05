import { Col } from "@components/atoms";
import { DashboardTrendSkeleton } from "./DashboardTrendSkeleton";
import { DashboardFilingStatusSkeleton } from "./DashboardFilingStatusSkeleton";
import { DashboardSummarySkeleton } from "./DashboardSummarySkeleton";
import { DashboardBreakdownSkeleton } from "./DashboardBreakdownSkeleton";
import { DashboardTrialBalanceSkeleton } from "./DashboardTrialBalanceSkeleton";

export interface DashboardSkeletonProps {
  year: number;
}

/**
 * ダッシュボードの読み込み中スケルトン。本物の並び（推移グラフ→申告ステータス→
 * 所得サマリー→消費税比較→内訳ドーナツ→損益計算書）を同じ形で再現し、
 * 出現時のレイアウトシフトと「別物が出た」感をなくす。見出しや項目名は
 * 実データと同じ文言をそのまま出す（FilingStatusPanel のスケルトンと同じ方針）。
 */
export const DashboardSkeleton = ({ year }: DashboardSkeletonProps) => {
  return (
    <Col gap="md">
      <DashboardTrendSkeleton />
      <DashboardFilingStatusSkeleton year={year} />
      <DashboardSummarySkeleton year={year} />
      <DashboardBreakdownSkeleton year={year} />
      <DashboardTrialBalanceSkeleton year={year} />
    </Col>
  );
};
