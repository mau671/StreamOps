import { Hono } from "hono";
import { sqlite } from "../../db.js";
import {
  addIntervalMs,
  ensureOrganizationSettings,
  now,
  ownOnly,
  requireAnyPermission,
  requirePermission,
  type Variables,
} from "./shared.js";

const paymentRoutes = new Hono<{ Variables: Variables }>();

paymentRoutes.get("/", requireAnyPermission(["payments.read", "payments.read.own"]), (c) => {
  const orgId = c.get("orgId");
  const userId = c.get("userId");
  const memberRole = c.get("memberRole");
  const onlyOwn = ownOnly(memberRole, "payments.read", "payments.read.own");
  const data = sqlite
    .prepare(
      `SELECT p.id, p.amountCents, p.currency, p.method, p.status, p.reference, p.createdAt,
              COALESCE(c.username, c.fullName) as customerName,
              s.id as subscriptionId
       FROM manual_payment p
       INNER JOIN customer c ON c.id = p.customerId
       LEFT JOIN subscription s ON s.id = p.subscriptionId
       WHERE p.organizationId = ?
         AND (? = 0 OR c.createdByUserId = ?)
       ORDER BY p.createdAt DESC`,
    )
    .all(orgId, onlyOwn ? 1 : 0, userId);

  return c.json({ ok: true, data });
});

paymentRoutes.post("/", requirePermission("payments.create"), async (c) => {
  const orgId = c.get("orgId");
  const body = await c.req.json<{
    customerId: string;
    subscriptionId?: string;
    amount?: number;
    amountCents?: number;
    currency?: string;
    method: string;
    reference?: string;
    notes?: string;
  }>();

  const id = crypto.randomUUID();
  const ts = now();
  const settings = ensureOrganizationSettings(orgId);
  const effectiveCurrency = body.currency ?? settings.currency;
  const computedAmountCents =
    body.amountCents ?? Math.max(0, Math.round((body.amount ?? 0) * 100));

  sqlite
    .prepare(
      `INSERT INTO manual_payment (
        id, organizationId, customerId, subscriptionId,
        amountCents, currency, method, reference, notes,
        status, createdAt, updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`,
    )
    .run(
      id,
      orgId,
      body.customerId,
      body.subscriptionId ?? null,
      computedAmountCents,
      effectiveCurrency,
      body.method,
      body.reference ?? null,
      body.notes ?? null,
      ts,
      ts,
    );

  return c.json({ ok: true, id });
});

paymentRoutes.post("/:paymentId/confirm", requirePermission("payments.confirm"), (c) => {
  const orgId = c.get("orgId");
  const userId = c.get("userId");
  const paymentId = c.req.param("paymentId");

  const payment = sqlite
    .prepare(
      `SELECT id, subscriptionId, status
       FROM manual_payment
       WHERE id = ? AND organizationId = ?`,
    )
    .get(paymentId, orgId) as
    | { id: string; subscriptionId: string | null; status: string }
    | undefined;

  if (!payment) {
    return c.json({ ok: false, message: "Pago no encontrado" }, 404);
  }

  if (payment.status === "confirmed") {
    return c.json({ ok: true, message: "Pago ya confirmado" });
  }

  const ts = now();
  const settings = ensureOrganizationSettings(orgId);

  sqlite.prepare("BEGIN").run();
  try {
    sqlite
      .prepare(
        `UPDATE manual_payment
         SET status = 'confirmed', confirmedAt = ?, paidAt = ?, confirmedByUserId = ?, updatedAt = ?
         WHERE id = ?`,
      )
      .run(ts, ts, userId, ts, paymentId);

    if (payment.subscriptionId) {
      const row = sqlite
        .prepare(
          `SELECT s.id, s.currentPeriodEnd, p.intervalUnit, p.intervalCount
           FROM subscription s
           INNER JOIN plan p ON p.id = s.planId
           WHERE s.id = ? AND s.organizationId = ?`,
        )
        .get(payment.subscriptionId, orgId) as
        | {
            id: string;
            currentPeriodEnd: number;
            intervalUnit: string;
            intervalCount: number;
          }
        | undefined;

      if (row) {
        const base = Math.max(ts, row.currentPeriodEnd);
        const newEnd = addIntervalMs(
          base,
          row.intervalUnit,
          row.intervalCount,
          settings.timezone,
        );

        sqlite
          .prepare(
            `UPDATE subscription
             SET status = 'active', currentPeriodStart = ?, currentPeriodEnd = ?, updatedAt = ?
             WHERE id = ?`,
          )
          .run(base, newEnd, ts, row.id);

        sqlite
          .prepare(
            `UPDATE media_account
             SET status = 'active', updatedAt = ?
             WHERE organizationId = ?
               AND subscriptionId = ?
               AND status IN ('disabled','provisioning')`,
          )
          .run(ts, orgId, row.id);
      }
    }

    sqlite.prepare("COMMIT").run();
  } catch (error) {
    sqlite.prepare("ROLLBACK").run();
    throw error;
  }

  return c.json({ ok: true });
});

export default paymentRoutes;
