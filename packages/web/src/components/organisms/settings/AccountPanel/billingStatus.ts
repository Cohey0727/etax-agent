/** 課金の状態ごとの表示名と、契約中（申し込みのボタンを出さない）として扱うか。 */
export const billingStatuses = {
  none: { label: "未契約", subscribed: false },
  active: { label: "契約中", subscribed: true },
  trialing: { label: "トライアル中", subscribed: true },
  past_due: { label: "支払い確認中", subscribed: false },
  canceled: { label: "解約済み", subscribed: false },
  incomplete: { label: "手続き未完了", subscribed: false },
  unpaid: { label: "未払い", subscribed: false },
} as const satisfies Record<string, { label: string; subscribed: boolean }>;

export type BillingStatus = keyof typeof billingStatuses;

export function isBillingStatus(value: string): value is BillingStatus {
  return Object.hasOwn(billingStatuses, value);
}
