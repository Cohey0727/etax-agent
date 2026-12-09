import {
  DeductionInputs,
  ExpandedIncomeBreakdown,
  TaxCreditInputs,
  computeFurusatoLimit,
  resolveTaxCreditInputs,
} from "@etax/shared";
import { useMemo, useState } from "react";
import { Card, Col, Row, Text } from "@components/atoms";
import { LabeledAmountField } from "@components/molecules/LabeledAmountField";
import { formatNumber } from "@utils";
import styles from "./FurusatoLimitPanel.css";

export interface FurusatoLimitPanelProps {
  /** 選択中の年度 */
  year: number;
  /** 合計所得金額（総合課税分） */
  totalIncome: number;
  deductions: DeductionInputs;
  taxCredits: TaxCreditInputs;
  /** 配当・一時・株式等譲渡の内訳（申告分離課税分と配当控除の対象額の解決に使う） */
  expanded: ExpandedIncomeBreakdown;
}

interface SummaryRowProps {
  label: string;
  value: number;
  muted?: boolean;
}

/** 金額の要約行（ラベル左・金額右）。 */
const SummaryRow = ({ label, value, muted = false }: SummaryRowProps) => (
  <Row gap="sm" justify="spaceBetween">
    <Text variant="muted">{label}</Text>
    <Text variant={muted ? "muted" : "body"}>{formatNumber(value)}円</Text>
  </Row>
);

/**
 * ふるさと納税の控除上限額のパネル。所得税・住民税の実計算（shared の
 * computeFurusatoLimit）で、自己負担が 2,000円に収まる寄付上限額と
 * 残りの寄付枠を表示する。寄附済み額の既定値は寄附金の合計額で、
 * ふるさと納税以外の寄附金がある場合はこのパネルで補正する
 * （補正値はこのパネルの表示だけに使い、申告入力には保存しない）。
 */
export const FurusatoLimitPanel = ({
  year,
  totalIncome,
  deductions,
  taxCredits,
  expanded,
}: FurusatoLimitPanelProps) => {
  const [donatedOverride, setDonatedOverride] = useState<number | null>(null);
  const donated = donatedOverride ?? deductions.donationsTotal;
  const result = useMemo(
    () =>
      computeFurusatoLimit({
        year,
        totalIncome,
        deductions,
        taxCredits: resolveTaxCreditInputs(taxCredits, expanded),
        separateTaxation: {
          stockIncome: expanded.separateStockIncome,
          dividendIncome: expanded.separateDividendIncome,
        },
        furusatoDonated: donated,
      }),
    [year, totalIncome, deductions, taxCredits, expanded, donated],
  );
  const resident = result.residentTaxAtLimit;
  const specialRatePercent = (result.breakdown.residentSpecialRate * 100).toFixed(2);

  return (
    <Card>
      <Col gap="md">
        <Col gap="sm">
          <Text variant="sectionTitle">ふるさと納税の控除上限額</Text>
          <Text variant="muted">
            所得税と住民税の実際の税額計算から、自己負担が2,000円に収まる
            寄付上限額を求めています。寄附金・所得控除・税額控除の入力が
            そのまま反映されます（住宅借入金等特別控除がある年は上限が 下がります）。
          </Text>
        </Col>

        <LabeledAmountField
          label="ふるさと納税として寄附済みの額"
          value={donated}
          onChange={setDonatedOverride}
        />
        <Text variant="muted">
          既定値は寄附金の合計額です。ふるさと納税以外の寄附金がある場合は、
          その分を差し引いた額に直してください。
        </Text>

        <Col gap="sm">
          <Row gap="sm" justify="spaceBetween">
            <Text>控除上限額（その年の寄付額の合計）</Text>
            <Text variant="statValue">{formatNumber(result.limit)}円</Text>
          </Row>
          <Row gap="sm" justify="spaceBetween">
            <Text>残りの寄付枠</Text>
            <Text variant="statValue">{formatNumber(result.remaining)}円</Text>
          </Row>
        </Col>

        <Text className={styles.subhead}>上限まで寄付した場合の控除の内訳</Text>
        <Col gap="sm">
          <SummaryRow label="所得税の軽減額" value={result.breakdown.incomeTaxSaving} />
          <SummaryRow label="住民税の基本分" value={result.breakdown.residentBasicCredit} />
          <SummaryRow
            label={`住民税の特例分（率 ${specialRatePercent}%）`}
            value={result.breakdown.residentSpecialCredit}
          />
          <SummaryRow label="自己負担額" value={result.breakdown.selfBurden} />
        </Col>

        <Text className={styles.subhead}>住民税（所得割）の内訳</Text>
        <Col gap="sm">
          <SummaryRow
            label="課税所得金額（1,000円未満切捨て）"
            value={resident.taxableIncome}
            muted
          />
          <SummaryRow
            label="所得割額（税額控除前）"
            value={resident.incomeLevyBeforeCredits}
            muted
          />
          <SummaryRow label="調整控除" value={resident.adjustmentCredit} muted />
          <SummaryRow
            label="特例分の上限額（所得割額の20%）"
            value={resident.donationSpecialCap}
            muted
          />
          <SummaryRow label="所得割額（税額控除後）" value={resident.incomeLevy} muted />
        </Col>
      </Col>
    </Card>
  );
};
