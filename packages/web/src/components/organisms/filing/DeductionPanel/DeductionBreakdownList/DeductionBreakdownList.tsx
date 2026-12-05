import { IncomeDeductionBreakdown } from "@etax/shared";
import { Col, Row, Text } from "@components/atoms";
import { formatNumber } from "@utils";

/** 所得控除の内訳表示ラベル（エンジンの内訳キー → 正式名称）。 */
const deductionLabels: readonly { key: keyof IncomeDeductionBreakdown; label: string }[] = [
  { key: "casualtyLoss", label: "雑損控除" },
  { key: "medical", label: "医療費控除" },
  { key: "socialInsurance", label: "社会保険料控除" },
  { key: "smallBusinessMutualAid", label: "小規模企業共済等掛金控除" },
  { key: "lifeInsurance", label: "生命保険料控除" },
  { key: "earthquakeInsurance", label: "地震保険料控除" },
  { key: "donations", label: "寄附金控除" },
  { key: "disability", label: "障害者控除" },
  { key: "widow", label: "寡婦控除" },
  { key: "singleParent", label: "ひとり親控除" },
  { key: "workingStudent", label: "勤労学生控除" },
  { key: "spouse", label: "配偶者控除" },
  { key: "spouseSpecial", label: "配偶者特別控除" },
  { key: "dependents", label: "扶養控除" },
  { key: "specialRelative", label: "特定親族特別控除" },
  { key: "basic", label: "基礎控除" },
];

export interface DeductionBreakdownListProps {
  breakdown: IncomeDeductionBreakdown;
}

/** 所得控除の内訳（金額のある控除だけ）と合計。 */
export const DeductionBreakdownList = ({ breakdown }: DeductionBreakdownListProps) => (
  <Col gap="sm">
    {deductionLabels
      .filter(({ key }) => breakdown[key] > 0)
      .map(({ key, label }) => (
        <Row key={key} gap="sm" justify="spaceBetween">
          <Text variant="muted">{label}</Text>
          <Text>{formatNumber(breakdown[key])}円</Text>
        </Row>
      ))}
    <Row gap="sm" justify="spaceBetween">
      <Text>所得控除の合計</Text>
      <Text variant="statValue">{formatNumber(breakdown.total)}円</Text>
    </Row>
  </Col>
);
