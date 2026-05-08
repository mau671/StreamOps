import { Hono } from "hono";
import { sqlite } from "../../db.js";
import { expireSubscriptions, ownOnly, requirePermission, type Variables } from "./shared.js";

const dashboardRoutes = new Hono<{ Variables: Variables }>();

dashboardRoutes.get("/", requirePermission("dashboard.read"), (c) => {
  const orgId = c.get("orgId");
  const userId = c.get("userId");
  const memberRole = c.get("memberRole");
  const ownCustomers = ownOnly(memberRole, "customers.read", "customers.read.own");
  const ownSubs = ownOnly(memberRole, "subscriptions.read", "subscriptions.read.own");
  expireSubscriptions(orgId);

  const customers = sqlite
    .prepare(
      "SELECT COUNT(*) as count FROM customer WHERE organizationId = ? AND (? = 0 OR createdByUserId = ?)",
    )
    .get(orgId, ownCustomers ? 1 : 0, userId) as { count: number };
  const plans = sqlite
    .prepare("SELECT COUNT(*) as count FROM plan WHERE organizationId = ? AND isActive = 1")
    .get(orgId) as { count: number };
  const activeSubscriptions = sqlite
    .prepare(
      `SELECT COUNT(*) as count
       FROM subscription s
       INNER JOIN customer c ON c.id = s.customerId
       WHERE s.organizationId = ?
         AND s.status IN ('trialing','active')
         AND (? = 0 OR c.createdByUserId = ?)`,
    )
    .get(orgId, ownSubs ? 1 : 0, userId) as { count: number };
  const expiredSubscriptions = sqlite
    .prepare(
      `SELECT COUNT(*) as count
       FROM subscription s
       INNER JOIN customer c ON c.id = s.customerId
       WHERE s.organizationId = ?
         AND s.status = 'expired'
         AND (? = 0 OR c.createdByUserId = ?)`,
    )
    .get(orgId, ownSubs ? 1 : 0, userId) as { count: number };

  return c.json({
    ok: true,
    data: {
      customers: customers.count,
      plans: plans.count,
      activeSubscriptions: activeSubscriptions.count,
      expiredSubscriptions: expiredSubscriptions.count,
    },
  });
});

export default dashboardRoutes;
