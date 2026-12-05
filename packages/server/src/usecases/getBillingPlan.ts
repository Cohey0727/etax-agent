/**
 * getBillingPlan.ts — 現在の所有者のプラン状態を返す（usecases）。
 */
import { createRoute, RouteHandler } from "@hono/zod-openapi";
import { billingEnabled } from "../gateways/stripeGateway";
import { getSubscriptionRow } from "../repositories/subscriptionRepository";
import { BillingPlanResponseSchema } from "../schemas/billing";
import { requireDb } from "../lib/errors";

export const getBillingPlanRoute = createRoute({
  method: "get",
  path: "/api/billing/plan",
  operationId: "getBillingPlan",
  tags: ["Billing"],
  summary: "課金プラン状態を取得",
  responses: {
    200: {
      content: { "application/json": { schema: BillingPlanResponseSchema } },
      description: "プラン状態",
    },
  },
});

export const getBillingPlanHandler: RouteHandler<typeof getBillingPlanRoute> = async (c) => {
  const db = requireDb();
  const row = await getSubscriptionRow(db);
  return c.json({
    billing_enabled: billingEnabled(),
    status: row?.status ?? "none",
    current_period_end: row?.currentPeriodEnd?.toISOString() ?? null,
  });
};
