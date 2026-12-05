/**
 * BillingPlanCard.tsx — 課金プランの状態表示（organisms/settings）。
 * 現在のプランと次回更新日を示し、未契約なら Stripe Checkout への
 * 申し込みボタンを出す。Stripe 未設定（billing_enabled=false）のときは
 * 「準備中」と表示する。有料は Pro プラン（月額490円・税込）だけ。
 */
import { Button, Card, Col, Row, Text } from "@components/atoms";
import { BillingPlan } from "@types";
import { formatDate } from "@utils";

type BillingPlanCardProps = {
  billing: BillingPlan | null;
  busy: boolean;
  onCheckout: () => void;
};

/** 課金の状態ごとの表示名と、契約中（申し込みのボタンを出さない）として扱うか。 */
const billingStatuses = {
  none: { label: "未契約", subscribed: false },
  active: { label: "契約中", subscribed: true },
  trialing: { label: "トライアル中", subscribed: true },
  past_due: { label: "支払い確認中", subscribed: false },
  canceled: { label: "解約済み", subscribed: false },
  incomplete: { label: "手続き未完了", subscribed: false },
  unpaid: { label: "未払い", subscribed: false },
} as const satisfies Record<string, { label: string; subscribed: boolean }>;

type BillingStatus = keyof typeof billingStatuses;

export const BillingPlanCard = ({ billing, busy, onCheckout }: BillingPlanCardProps) => {
  // 課金の状態はサーバーが決済サービスの値をそのまま返すので、知っている値だけを状態として扱う。
  const status =
    billing && isBillingStatus(billing.status) ? billingStatuses[billing.status] : null;
  const billingLabel = billing ? (status?.label ?? billing.status) : "取得できませんでした";
  const subscribed = status?.subscribed ?? false;

  return (
    <Card>
      <Col gap="md">
        <Text variant="sectionTitle">課金プラン</Text>
        <Text variant="caption">
          有料は Pro
          プラン（月額490円・税込）だけです。税務シーズンだけの利用もでき、月単位で解約できます。
        </Text>
        {!billing || !billing.billing_enabled ? (
          <Text variant="caption">課金は現在準備中です。</Text>
        ) : (
          <Col gap="sm">
            <Row gap="md">
              <Text variant="statLabel">現在のプラン</Text>
              <Text>{billingLabel}</Text>
            </Row>
            {billing.current_period_end ? (
              <Row gap="md">
                <Text variant="statLabel">次回更新日</Text>
                <Text>{formatDate(billing.current_period_end)}</Text>
              </Row>
            ) : null}
            {!subscribed ? (
              <Row gap="sm">
                <Button size="sm" onClick={onCheckout} disabled={busy} disabledReason="処理中です">
                  月額490円で始める
                </Button>
              </Row>
            ) : null}
          </Col>
        )}
      </Col>
    </Card>
  );
};

function isBillingStatus(value: string): value is BillingStatus {
  return Object.hasOwn(billingStatuses, value);
}
