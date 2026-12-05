import { ReactNode } from "react";
import { Card, Col, Text } from "@components/atoms";

/** 固定資産の集計値を出す統計カード。 */
export const FixedAssetStatCard = ({ label, children }: { label: string; children: ReactNode }) => (
  <Card>
    <Col gap="sm">
      <Text variant="statLabel">{label}</Text>
      <Text variant="statValue">{children}</Text>
    </Col>
  </Card>
);
