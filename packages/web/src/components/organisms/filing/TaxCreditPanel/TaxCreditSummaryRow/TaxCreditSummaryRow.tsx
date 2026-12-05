import { Row, Text } from "@components/atoms";
import { formatNumber } from "@utils";

export interface TaxCreditSummaryRowProps {
  label: string;
  value: number;
  muted?: boolean;
}

export const TaxCreditSummaryRow = ({ label, value, muted = false }: TaxCreditSummaryRowProps) => (
  <Row gap="sm" justify="spaceBetween">
    <Text variant="muted">{label}</Text>
    <Text variant={muted ? "muted" : "body"}>{formatNumber(value)}円</Text>
  </Row>
);
