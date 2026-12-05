import { FilingFigures, FilingSnapshotFigures, FilingType } from "@etax/shared";
import { Col } from "@components/atoms";
import { ConfirmComparePanel } from "@components/organisms/filing/ConfirmComparePanel";
import { TaxSummary } from "@components/organisms/filing/TaxSummary";
import { FilingSnapshot } from "@types";

/** 各項目の行の直下に出す、その項目の結果の数字が受け取る値。 */
export interface FilingCalculationItemFiguresProps {
  figures: FilingFigures;
  filingType: FilingType;
  ledgerTransactionCount: number;
  calculated: boolean;
  snapshots: FilingSnapshot[] | null;
  currentFigures: FilingSnapshotFigures;
}

/** 「控除・計算」の行の下: 税額の要約と前回確定との差分。 */
export function FilingCalculationItemFigures({
  figures,
  calculated,
  snapshots,
  currentFigures,
}: FilingCalculationItemFiguresProps) {
  return (
    <Col gap="md">
      <TaxSummary taxResult={figures.taxResult} />
      <ConfirmComparePanel
        calculated={calculated}
        snapshots={snapshots}
        currentFigures={currentFigures}
      />
    </Col>
  );
}
