import { Hono } from "hono";
import { sqlite } from "../../db.js";
import {
  ownOnly,
  createSubscription,
  expireSubscriptions,
  requireAnyPermission,
  requirePermission,
  type Variables,
} from "./shared.js";

const subscriptionRoutes = new Hono<{ Variables: Variables }>();

subscriptionRoutes.get(
  "/",
  requireAnyPermission(["subscriptions.read", "subscriptions.read.own"]),
  (c) => {
  const orgId = c.get("orgId");
  const userId = c.get("userId");
  const memberRole = c.get("memberRole");
  const onlyOwn = ownOnly(memberRole, "subscriptions.read", "subscriptions.read.own");
  expireSubscriptions(orgId);

  const data = sqlite
    .prepare(
      `SELECT s.id, s.status, s.currentPeriodStart, s.currentPeriodEnd, s.createdAt,
              COALESCE(c.username, c.fullName) as customerName,
              p.name as planName,
              p.priceCents,
              p.currency
       FROM subscription s
       INNER JOIN customer c ON c.id = s.customerId
       INNER JOIN plan p ON p.id = s.planId
       WHERE s.organizationId = ?
         AND (? = 0 OR c.createdByUserId = ?)
       ORDER BY s.createdAt DESC`,
    )
    .all(orgId, onlyOwn ? 1 : 0, userId);

  return c.json({ ok: true, data });
});

subscriptionRoutes.post("/", requirePermission("subscriptions.create"), async (c) => {
  const orgId = c.get("orgId");
  const body = await c.req.json<{
    customerId: string;
    planId: string;
    startWithTrial?: boolean;
  }>();

  const plan = sqlite
    .prepare(
      `SELECT id, intervalUnit, intervalCount, trialDays, autoDisableOnExpiry
       FROM plan
       WHERE id = ? AND organizationId = ?`,
    )
    .get(body.planId, orgId) as
    | {
        id: string;
        intervalUnit: string;
        intervalCount: number;
        trialDays: number | null;
        autoDisableOnExpiry: number;
      }
    | undefined;

  if (!plan) {
    return c.json({ ok: false, message: "Plan no encontrado" }, 404);
  }

  const customer = sqlite
    .prepare("SELECT id FROM customer WHERE id = ? AND organizationId = ?")
    .get(body.customerId, orgId) as { id: string } | undefined;

  if (!customer) {
    return c.json({ ok: false, message: "Cliente no encontrado" }, 404);
  }

  const { subscriptionId } = createSubscription({
    orgId,
    customerId: body.customerId,
    plan,
    startWithTrial: body.startWithTrial,
  });

  return c.json({ ok: true, id: subscriptionId });
});

export default subscriptionRoutes;
