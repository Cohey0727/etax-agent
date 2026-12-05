import { ReactNode } from "react";
import { Card, Col, Text } from "@components/atoms";

/** 帳簿の集計値を出す統計カード。 */
export const LedgerStatCard = ({ label, children }: { label: string; children: ReactNode }) => (
  <Card>
    <Col gap="none">
      <Text variant="statLabel">{label}</Text>
      <Text variant="statValue">{children}</Text>
    </Col>
  </Card>
);
