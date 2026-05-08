import { Hono } from "hono";
import { sqlite } from "../../db.js";
import {
  ensureOrganizationSettings,
  generatePlanCode,
  listEligiblePlanServers,
  now,
  requirePermission,
  syncPlanServers,
  type Variables,
} from "./shared.js";

const planRoutes = new Hono<{ Variables: Variables }>();

planRoutes.get("/", requirePermission("plans.read"), (c) => {
  const orgId = c.get("orgId");
  const data = sqlite
    .prepare(
      `SELECT id, code, name, description, priceCents, currency, intervalUnit, intervalCount,
              trialDays, graceDays, autoDisableOnExpiry, maxUsers, maxConcurrentStreams,
              featuresJson, autoAssignLeastLoaded, isActive, createdAt,
              (
                SELECT COUNT(*)
                FROM plan_server ps
                WHERE ps.planId = plan.id
                  AND ps.organizationId = plan.organizationId
              ) as assignedServers
       FROM plan
       WHERE organizationId = ?
       ORDER BY createdAt DESC`,
    )
    .all(orgId);

  return c.json({ ok: true, data });
});

planRoutes.post("/", requirePermission("plans.create"), async (c) => {
  const orgId = c.get("orgId");
  const body = await c.req.json<{
    code?: string;
    name: string;
    description?: string;
    price?: number;
    priceCents?: number;
    currency?: string;
    intervalUnit: "day" | "week" | "month" | "year";
    intervalCount: number;
    trialDays?: number;
    graceDays?: number;
    autoDisableOnExpiry?: boolean;
    autoAssignLeastLoaded?: boolean;
    serverIds?: string[];
    maxUsers?: number;
    maxConcurrentStreams?: number;
    featuresJson?: string;
  }>();

  if (!body.name?.trim()) {
    return c.json({ ok: false, message: "name es requerido" }, 400);
  }

  const id = crypto.randomUUID();
  const ts = now();
  const settings = ensureOrganizationSettings(orgId);
  const effectiveCode = body.code?.trim() || generatePlanCode(body.name);
  const effectiveCurrency = body.currency ?? settings.currency;
  const computedPriceCents =
    body.priceCents ?? Math.max(0, Math.round((body.price ?? 0) * 100));
  const serverIds = Array.isArray(body.serverIds) ? Array.from(new Set(body.serverIds)) : [];

  if (serverIds.length > 0) {
    const placeholders = serverIds.map(() => "?").join(",");
    const params = [orgId, ...serverIds];
    const rows = sqlite
      .prepare(
        `SELECT id
         FROM media_server
         WHERE organizationId = ?
           AND id IN (${placeholders})`,
      )
      .all(...params) as Array<{ id: string }>;

    if (rows.length !== serverIds.length) {
      return c.json({ ok: false, message: "Uno o más servidores no son válidos." }, 400);
    }
  }

  sqlite
    .prepare(
      `INSERT INTO plan (
        id, organizationId, code, name, description, priceCents, currency,
        intervalUnit, intervalCount, trialDays, graceDays, autoDisableOnExpiry,
        maxUsers, maxConcurrentStreams, featuresJson, autoAssignLeastLoaded,
        isActive, createdAt, updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
    )
    .run(
      id,
      orgId,
      effectiveCode,
      body.name.trim(),
      body.description ?? null,
      computedPriceCents,
      effectiveCurrency,
      body.intervalUnit,
      body.intervalCount ?? 1,
      body.trialDays ?? null,
      body.graceDays ?? 0,
      body.autoDisableOnExpiry === false ? 0 : 1,
      body.maxUsers ?? null,
      body.maxConcurrentStreams ?? null,
      body.featuresJson ?? null,
      body.autoAssignLeastLoaded ? 1 : 0,
      ts,
      ts,
    );

  syncPlanServers(id, orgId, serverIds);

  return c.json({ ok: true, id });
});

planRoutes.get("/:planId/servers", requirePermission("plans.read"), (c) => {
  const orgId = c.get("orgId");
  const planId = c.req.param("planId");

  const plan = sqlite
    .prepare(
      `SELECT id, autoAssignLeastLoaded
       FROM plan
       WHERE id = ? AND organizationId = ?
       LIMIT 1`,
    )
    .get(planId, orgId) as { id: string; autoAssignLeastLoaded: number } | undefined;

  if (!plan) {
    return c.json({ ok: false, message: "Plan no encontrado." }, 404);
  }

  const servers = listEligiblePlanServers(orgId, planId);

  return c.json({
    ok: true,
    data: {
      autoAssignLeastLoaded: Boolean(plan.autoAssignLeastLoaded),
      servers: servers.map((server) => ({
        id: server.id,
        name: server.name,
        provider: server.provider,
        activeUsers: server.activeUsers,
      })),
    },
  });
});

planRoutes.get("/:planId/server-assignment", requirePermission("plans.read"), (c) => {
  const orgId = c.get("orgId");
  const planId = c.req.param("planId");

  const plan = sqlite
    .prepare(
      `SELECT id, autoAssignLeastLoaded
       FROM plan
       WHERE id = ? AND organizationId = ?
       LIMIT 1`,
    )
    .get(planId, orgId) as { id: string; autoAssignLeastLoaded: number } | undefined;

  if (!plan) {
    return c.json({ ok: false, message: "Plan no encontrado." }, 404);
  }

  const servers = sqlite
    .prepare(
      `SELECT s.id,
              s.name,
              s.provider,
              s.isActive,
              COUNT(ma.id) as activeUsers,
              CASE WHEN ps.id IS NULL THEN 0 ELSE 1 END as selected
       FROM media_server s
       LEFT JOIN plan_server ps
         ON ps.serverId = s.id
        AND ps.planId = ?
        AND ps.organizationId = s.organizationId
       LEFT JOIN media_account ma
         ON ma.serverId = s.id
        AND ma.organizationId = s.organizationId
        AND ma.status IN ('active','provisioning')
       WHERE s.organizationId = ?
       GROUP BY s.id
       ORDER BY s.createdAt DESC`,
    )
    .all(planId, orgId);

  return c.json({
    ok: true,
    data: {
      autoAssignLeastLoaded: Boolean(plan.autoAssignLeastLoaded),
      servers,
    },
  });
});

planRoutes.put("/:planId/server-assignment", requirePermission("plans.create"), async (c) => {
  const orgId = c.get("orgId");
  const planId = c.req.param("planId");
  const body = await c.req.json<{
    serverIds?: string[];
    autoAssignLeastLoaded?: boolean;
  }>();

  const plan = sqlite
    .prepare(
      `SELECT id
       FROM plan
       WHERE id = ? AND organizationId = ?
       LIMIT 1`,
    )
    .get(planId, orgId) as { id: string } | undefined;

  if (!plan) {
    return c.json({ ok: false, message: "Plan no encontrado." }, 404);
  }

  const serverIds = Array.isArray(body.serverIds) ? Array.from(new Set(body.serverIds)) : [];

  if (serverIds.length === 0) {
    return c.json({ ok: false, message: "Debes seleccionar al menos un servidor." }, 400);
  }

  const placeholders = serverIds.map(() => "?").join(",");
  const rows = sqlite
    .prepare(
      `SELECT id
       FROM media_server
       WHERE organizationId = ?
         AND isActive = 1
         AND id IN (${placeholders})`,
    )
    .all(orgId, ...serverIds) as Array<{ id: string }>;

  if (rows.length !== serverIds.length) {
    return c.json(
      {
        ok: false,
        message: "Uno o más servidores no existen o no están activos en esta organización.",
      },
      400,
    );
  }

  const ts = now();

  sqlite
    .prepare(
      `UPDATE plan
       SET autoAssignLeastLoaded = ?, updatedAt = ?
       WHERE id = ? AND organizationId = ?`,
    )
    .run(body.autoAssignLeastLoaded ? 1 : 0, ts, planId, orgId);

  syncPlanServers(planId, orgId, serverIds);

  return c.json({ ok: true });
});

export default planRoutes;
