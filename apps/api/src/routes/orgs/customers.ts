import { Hono } from "hono";
import { sqlite } from "../../db.js";
import { createRemoteUserOnServer } from "../../media-providers.js";
import { encryptAtRest } from "../../security/crypto.js";
import {
  canAccessCustomer,
  createSubscription,
  now,
  ownOnly,
  pickServerForPlan,
  requireAnyPermission,
  requirePermission,
  type PlanServerCandidate,
  type Variables,
  validateMemberQuota,
  validatePlanScope,
  validateServerScope,
} from "./shared.js";

const customerRoutes = new Hono<{ Variables: Variables }>();

customerRoutes.get("/", requireAnyPermission(["customers.read", "customers.read.own"]), (c) => {
  const orgId = c.get("orgId");
  const userId = c.get("userId");
  const memberRole = c.get("memberRole");
  const onlyOwn = ownOnly(memberRole, "customers.read", "customers.read.own");

  const data = sqlite
    .prepare(
      `SELECT c.id,
              COALESCE(c.username, c.fullName) as username,
              c.email,
              c.status,
              c.createdAt,
              sub.id as subscriptionId,
              sub.status as subscriptionStatus,
              sub.currentPeriodEnd,
              p.id as planId,
              p.name as planName,
              ms.name as serverName,
              ma.status as accessStatus
       FROM customer c
       LEFT JOIN subscription sub ON sub.id = (
         SELECT s.id
         FROM subscription s
         WHERE s.organizationId = c.organizationId
           AND s.customerId = c.id
           AND s.status IN ('trialing','active','past_due')
         ORDER BY s.createdAt DESC
         LIMIT 1
       )
       LEFT JOIN plan p ON p.id = sub.planId
       LEFT JOIN media_account ma ON ma.id = (
         SELECT m.id
         FROM media_account m
         WHERE m.organizationId = c.organizationId
           AND m.customerId = c.id
           AND (sub.id IS NULL OR m.subscriptionId = sub.id)
         ORDER BY m.createdAt DESC
         LIMIT 1
       )
       LEFT JOIN media_server ms ON ms.id = ma.serverId
       WHERE c.organizationId = ?
         AND (? = 0 OR c.createdByUserId = ?)
       ORDER BY c.createdAt DESC`,
    )
    .all(orgId, onlyOwn ? 1 : 0, userId);

  return c.json({ ok: true, data });
});

customerRoutes.post("/", requirePermission("customers.create"), async (c) => {
  const orgId = c.get("orgId");
  const userId = c.get("userId");
  const memberId = c.get("memberId");
  const memberRole = c.get("memberRole");
  const body = await c.req.json<{
    username: string;
    email?: string;
    password: string;
    planId?: string;
    startWithTrial?: boolean;
    serverId?: string;
    registerPayment?: boolean;
    paymentAmount?: number;
    paymentAmountCents?: number;
    paymentMethod?: string;
    paymentReference?: string;
    paymentNotes?: string;
    confirmPayment?: boolean;
  }>();

  if (!body.username?.trim() || !body.password) {
    return c.json({ ok: false, message: "username y password son requeridos" }, 400);
  }

  if (memberRole === "reseller") {
    validateMemberQuota(orgId, memberId, userId);
  }

  const username = body.username.trim();
  const email = body.email?.trim() || null;

  const existingCustomer = sqlite
    .prepare(
      `SELECT id
       FROM customer
       WHERE organizationId = ?
         AND lower(username) = lower(?)
       LIMIT 1`,
    )
    .get(orgId, username) as { id: string } | undefined;

  if (existingCustomer) {
    return c.json({ ok: false, message: "Ya existe un cliente con ese nombre de usuario." }, 409);
  }

  if (!body.planId) {
    const id = crypto.randomUUID();
    const ts = now();

    sqlite
      .prepare(
        `INSERT INTO customer (id, organizationId, createdByUserId, fullName, username, email, password, status, createdAt, updatedAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`,
      )
      .run(id, orgId, userId, username, username, email, encryptAtRest(body.password), ts, ts);

    return c.json({ ok: true, id });
  }

  if (memberRole === "reseller") {
    validatePlanScope(orgId, memberId, body.planId);
    if (body.serverId) {
      validateServerScope(orgId, memberId, body.serverId);
    }
  }

  const plan = sqlite
    .prepare(
      `SELECT id,
              intervalUnit,
              intervalCount,
              trialDays,
              autoDisableOnExpiry,
              autoAssignLeastLoaded,
              priceCents,
              currency
       FROM plan
       WHERE id = ?
         AND organizationId = ?
         AND isActive = 1`,
    )
    .get(body.planId, orgId) as
    | {
        id: string;
        intervalUnit: string;
        intervalCount: number;
        trialDays: number | null;
        autoDisableOnExpiry: number;
        autoAssignLeastLoaded: number;
        priceCents: number;
        currency: string;
      }
    | undefined;

  if (!plan) {
    return c.json({ ok: false, message: "Plan no encontrado o inactivo." }, 404);
  }

  let server: PlanServerCandidate;

  try {
    server = pickServerForPlan({
      orgId,
      planId: plan.id,
      autoAssignLeastLoaded: Boolean(plan.autoAssignLeastLoaded),
      requestedServerId: body.serverId,
    });
  } catch (error) {
    return c.json(
      {
        ok: false,
        message:
          error instanceof Error
            ? error.message
            : "No se pudo resolver el servidor para este plan.",
      },
      400,
    );
  }

  try {
    const { remoteUserId } = await createRemoteUserOnServer({
      server: {
        provider: server.provider,
        name: server.name,
        baseUrl: server.baseUrl,
        apiToken: server.apiToken,
      },
      username,
      password: body.password,
    });

    const customerId = crypto.randomUUID();
    const ts = now();

    sqlite.prepare("BEGIN").run();

    sqlite
      .prepare(
        `INSERT INTO customer (id, organizationId, createdByUserId, fullName, username, email, password, status, createdAt, updatedAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`,
      )
      .run(
        customerId,
        orgId,
        userId,
        username,
        username,
        email,
        encryptAtRest(body.password),
        ts,
        ts,
      );

    const subscription = createSubscription({
      orgId,
      customerId,
      plan,
      startWithTrial: body.startWithTrial,
    });

    const mediaAccountId = crypto.randomUUID();

    sqlite
      .prepare(
        `INSERT INTO media_account (
          id, organizationId, serverId, customerId, subscriptionId, provider,
          username, remoteUserId, status, createdAt, updatedAt
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`,
      )
      .run(
        mediaAccountId,
        orgId,
        server.id,
        customerId,
        subscription.subscriptionId,
        server.provider,
        username,
        remoteUserId,
        ts,
        ts,
      );

    let paymentId: string | null = null;

    if (body.registerPayment) {
      paymentId = crypto.randomUUID();
      const amountCents =
        body.paymentAmountCents ??
        Math.max(0, Math.round((body.paymentAmount ?? plan.priceCents / 100) * 100));
      const isConfirmed = body.confirmPayment !== false;

      sqlite
        .prepare(
          `INSERT INTO manual_payment (
            id, organizationId, customerId, subscriptionId,
            amountCents, currency, method, reference, notes,
            status, paidAt, confirmedAt, confirmedByUserId, createdAt, updatedAt
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          paymentId,
          orgId,
          customerId,
          subscription.subscriptionId,
          amountCents,
          plan.currency,
          body.paymentMethod?.trim() || "bank_transfer",
          body.paymentReference?.trim() || null,
          body.paymentNotes?.trim() || null,
          isConfirmed ? "confirmed" : "pending",
          isConfirmed ? ts : null,
          isConfirmed ? ts : null,
          isConfirmed ? userId : null,
          ts,
          ts,
        );
    }

    sqlite.prepare("COMMIT").run();

    return c.json({
      ok: true,
      id: customerId,
      data: {
        customerId,
        subscriptionId: subscription.subscriptionId,
        mediaAccountId,
        paymentId,
        serverName: server.name,
        subscriptionStatus: subscription.status,
      },
    });
  } catch (error) {
    try {
      sqlite.prepare("ROLLBACK").run();
    } catch {
      // noop
    }

    return c.json(
      {
        ok: false,
        message:
          error instanceof Error
            ? error.message
            : "No se pudo crear el cliente con aprovisionamiento.",
      },
      502,
    );
  }
});

customerRoutes.put(
  "/:customerId",
  requireAnyPermission(["customers.update", "customers.update.own"]),
  async (c) => {
    const orgId = c.get("orgId");
    const userId = c.get("userId");
    const memberRole = c.get("memberRole");
    const customerId = c.req.param("customerId");
    const body = await c.req.json<{
      username?: string;
      email?: string | null;
      password?: string;
      status?: string;
    }>();

    const customer = sqlite
      .prepare(
        `SELECT id, username, email, password, status
         FROM customer
         WHERE id = ? AND organizationId = ?
         LIMIT 1`,
      )
      .get(customerId, orgId) as
      | {
          id: string;
          username: string;
          email: string | null;
          password: string | null;
          status: string;
        }
      | undefined;

    if (!customer) {
      return c.json({ ok: false, message: "Cliente no encontrado" }, 404);
    }

    const canEdit = canAccessCustomer(
      orgId,
      userId,
      memberRole,
      customerId,
      "customers.update",
      "customers.update.own",
    );

    if (!canEdit) {
      return c.json(
        { ok: false, errorCode: "FORBIDDEN", message: "No puedes editar este cliente." },
        403,
      );
    }

    const nextUsername = body.username?.trim() || customer.username;

    if (!nextUsername) {
      return c.json({ ok: false, message: "El nombre de usuario es obligatorio." }, 400);
    }

    const duplicate = sqlite
      .prepare(
        `SELECT id
         FROM customer
         WHERE organizationId = ?
           AND id != ?
           AND lower(username) = lower(?)
         LIMIT 1`,
      )
      .get(orgId, customerId, nextUsername) as { id: string } | undefined;

    if (duplicate) {
      return c.json(
        { ok: false, message: "Ya existe otro cliente con ese nombre de usuario." },
        409,
      );
    }

    const nextEmail = body.email === undefined ? customer.email : body.email?.trim() || null;
    const nextPassword = body.password?.trim()
      ? encryptAtRest(body.password)
      : customer.password;
    const nextStatus = body.status?.trim() || customer.status;
    const ts = now();

    sqlite
      .prepare(
        `UPDATE customer
         SET fullName = ?,
             username = ?,
             email = ?,
             password = ?,
             status = ?,
             updatedAt = ?
         WHERE id = ? AND organizationId = ?`,
      )
      .run(
        nextUsername,
        nextUsername,
        nextEmail,
        nextPassword,
        nextStatus,
        ts,
        customerId,
        orgId,
      );

    return c.json({ ok: true });
  },
);

customerRoutes.delete(
  "/:customerId",
  requireAnyPermission(["customers.delete", "customers.delete.own"]),
  (c) => {
    const orgId = c.get("orgId");
    const userId = c.get("userId");
    const memberRole = c.get("memberRole");
    const customerId = c.req.param("customerId");

    const customer = sqlite
      .prepare("SELECT id FROM customer WHERE id = ? AND organizationId = ? LIMIT 1")
      .get(customerId, orgId) as { id: string } | undefined;

    if (!customer) {
      return c.json({ ok: false, message: "Cliente no encontrado" }, 404);
    }

    const canDelete = canAccessCustomer(
      orgId,
      userId,
      memberRole,
      customerId,
      "customers.delete",
      "customers.delete.own",
    );

    if (!canDelete) {
      return c.json(
        { ok: false, errorCode: "FORBIDDEN", message: "No puedes eliminar este cliente." },
        403,
      );
    }

    sqlite.prepare("DELETE FROM customer WHERE id = ? AND organizationId = ?").run(customerId, orgId);

    return c.json({ ok: true });
  },
);

export default customerRoutes;
