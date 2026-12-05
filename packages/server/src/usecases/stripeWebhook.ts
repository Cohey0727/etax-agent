/**
 * stripeWebhook.ts — Stripe Webhook を受けて課金状態を同期する（usecases）。
 * 認証は署名検証（STRIPE_WEBHOOK_SECRET）が担うため、セッション認証の
 * 対象外パスとして登録する。
 */
import { createRoute, RouteHandler } from "@hono/zod-openapi";
import { HTTPException } from "hono/http-exception";
import { verifyWebhookSignature } from "../gateways/stripeGateway";
import {
  getSubscriptionByCustomerId,
  getSubscriptionRow,
  recordStripeEventIfNew,
  upsertSubscriptionRow,
} from "../repositories/subscriptionRepository";
import { WebhookReceivedResponseSchema } from "../schemas/billing";
import { requireDb } from "../lib/errors";

export const stripeWebhookRoute = createRoute({
  method: "post",
  path: "/api/billing/webhook",
  operationId: "stripeWebhook",
  tags: ["Billing"],
  summary: "Stripe Webhook を受信して課金状態を同期",
  request: {
    body: {
      content: {
        // 署名は受信したバイト列そのものに対して検証するため、バリデータで読み直さない
        // （OpenAPI の型だけを書き、ハンドラが生のまま読む）。
        "application/json": {
          schema: { type: "object", description: "Stripe のイベント" },
        },
      },
      required: true,
    },
  },
  responses: {
    200: {
      content: { "application/json": { schema: WebhookReceivedResponseSchema } },
      description: "受信した",
    },
  },
});

interface StripeObject {
  id?: string;
  customer?: string;
  subscription?: string;
  status?: string;
  payment_status?: string;
  current_period_end?: number;
  items?: { data?: { current_period_end?: number }[] };
  client_reference_id?: string;
  metadata?: Record<string, string>;
}

/**
 * サブスクリプションの期間終了。現行の API では期間はサブスクリプション項目
 * （items.data）ごとに持つため、その最も早い終了を使う。項目に無ければ
 * サブスクリプション直下の値（項目へ移る前の API バージョン）を使う。
 * どちらも無ければ undefined（保存済みの期間終了を消さない）。
 */
function periodEnd(obj: StripeObject): Date | undefined {
  const itemEnds = (obj.items?.data ?? [])
    .map((item) => item.current_period_end)
    .filter((sec): sec is number => typeof sec === "number" && Number.isFinite(sec));
  const sec = itemEnds.length > 0 ? Math.min(...itemEnds) : obj.current_period_end;
  return typeof sec === "number" && Number.isFinite(sec) ? new Date(sec * 1000) : undefined;
}

/** イベントの作成時刻（順序逆転の判定用）。数値でなければ null。 */
function eventCreatedDate(sec: number | undefined): Date | null {
  return typeof sec === "number" && Number.isFinite(sec) ? new Date(sec * 1000) : null;
}

export const stripeWebhookHandler: RouteHandler<typeof stripeWebhookRoute> = async (c) => {
  const db = requireDb();
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) throw new HTTPException(503, { message: "Webhook が設定されていません" });
  const payload = await c.req.text();
  if (!verifyWebhookSignature(payload, c.req.header("stripe-signature"), secret)) {
    throw new HTTPException(400, { message: "署名が不正です" });
  }
  let event: {
    id?: string;
    type?: string;
    created?: number;
    data?: { object?: StripeObject };
  };
  try {
    event = JSON.parse(payload) as typeof event;
  } catch {
    throw new HTTPException(400, { message: "Webhook の JSON が不正です" });
  }
  const obj = event.data?.object ?? {};
  const customerId = typeof obj.customer === "string" ? obj.customer : "";
  const eventCreated = eventCreatedDate(event.created);

  // 冪等性と状態更新を1トランザクションに収める（重複再送の並行処理と、
  // 更新成功後のイベント未記録・途中失敗での誤記録の両方を防ぐ）。
  const eventId = typeof event.id === "string" && event.id !== "" ? event.id : null;

  // 順序逆転への耐性: 適用済みのイベントより古いイベントでは上書きしない。
  const isStale = (lastEventCreatedAt: Date | null | undefined): boolean =>
    Boolean(
      eventCreated && lastEventCreatedAt && eventCreated.getTime() < lastEventCreatedAt.getTime(),
    );

  await db.transaction(async (tx) => {
    if (eventId) {
      const inserted = await recordStripeEventIfNew(tx, eventId, event.type ?? "");
      if (!inserted) return;
    }
    if (event.type === "checkout.session.completed") {
      // 支払いが完了していないセッション（payment_status が unpaid 等）では
      // プランを有効化しない。トライアル等で支払い不要な場合は
      // no_payment_required が来るので、それは有効化してよい。
      const paymentStatus = obj.payment_status;
      const userId = Number(obj.client_reference_id ?? obj.metadata?.user_id);
      if (
        (paymentStatus === "paid" || paymentStatus === "no_payment_required") &&
        Number.isInteger(userId) &&
        userId > 0
      ) {
        const existing = await getSubscriptionRow(tx, userId);
        if (!isStale(existing?.lastEventCreatedAt)) {
          await upsertSubscriptionRow(tx, userId, {
            stripeCustomerId: customerId,
            stripeSubscriptionId: typeof obj.subscription === "string" ? obj.subscription : "",
            status: "active",
            ...(eventCreated ? { lastEventCreatedAt: eventCreated } : {}),
          });
        }
      }
    } else if (
      event.type === "customer.subscription.updated" ||
      event.type === "customer.subscription.deleted"
    ) {
      const existing = customerId ? await getSubscriptionByCustomerId(tx, customerId) : undefined;
      const userId = existing?.ownerUserId ?? Number(obj.metadata?.user_id);
      const subscriptionId = typeof obj.id === "string" ? obj.id : undefined;
      // 同じ顧客に別のサブスクリプション（解約前の古い契約など）があっても、
      // 記録中の契約以外のイベントで状態を上書きしない。
      const isTrackedSubscription =
        !existing?.stripeSubscriptionId || existing.stripeSubscriptionId === subscriptionId;
      if (
        Number.isInteger(userId) &&
        userId > 0 &&
        isTrackedSubscription &&
        !isStale(existing?.lastEventCreatedAt)
      ) {
        await upsertSubscriptionRow(tx, userId, {
          stripeCustomerId: customerId || undefined,
          stripeSubscriptionId: subscriptionId,
          status:
            event.type === "customer.subscription.deleted" ? "canceled" : (obj.status ?? "active"),
          currentPeriodEnd: periodEnd(obj),
          ...(eventCreated ? { lastEventCreatedAt: eventCreated } : {}),
        });
      }
    }
  });
  return c.json({ received: true });
};
