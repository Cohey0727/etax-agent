import { FilingFigures, FilingSnapshotFigures, FilingType } from "@etax/shared";
import { IncomeSummary } from "@components/organisms/filing/IncomeSummary";
import { FilingSnapshot } from "@types";

/** 各項目の行の直下に出す、その項目の結果の数字が受け取る値。 */
export interface FilingIncomeItemFiguresProps {
  figures: FilingFigures;
  filingType: FilingType;
  ledgerTransactionCount: number;
  calculated: boolean;
  snapshots: FilingSnapshot[] | null;
  currentFigures: FilingSnapshotFigures;
}

/** 「収支」の行の下: 収支と所得の要約。 */
export function FilingIncomeItemFigures({
  figures,
  filingType,
  ledgerTransactionCount,
}: FilingIncomeItemFiguresProps) {
  return (
    <IncomeSummary
      figures={figures}
      filingType={filingType}
      ledgerTransactionCount={ledgerTransactionCount}
    />
  );
}
