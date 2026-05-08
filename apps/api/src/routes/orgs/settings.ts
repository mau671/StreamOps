import { Hono } from "hono";
import { sqlite } from "../../db.js";
import { ensureOrganizationSettings, now, requirePermission, type Variables } from "./shared.js";

const settingsRoutes = new Hono<{ Variables: Variables }>();

settingsRoutes.get("/", requirePermission("settings.read"), (c) => {
  const orgId = c.get("orgId");
  const org = sqlite
    .prepare("SELECT id, name, slug, createdAt FROM organization WHERE id = ?")
    .get(orgId);
  const settings = ensureOrganizationSettings(orgId);

  return c.json({ ok: true, data: { ...(org ?? {}), ...settings } });
});

settingsRoutes.put("/", requirePermission("settings.update"), async (c) => {
  const orgId = c.get("orgId");
  const body = await c.req.json<{
    currency?: string;
    timezone?: string;
  }>();

  const current = ensureOrganizationSettings(orgId);
  const currency = body.currency?.trim() || current.currency;
  const timezone = body.timezone?.trim() || current.timezone;

  const ts = now();

  sqlite
    .prepare(
      `UPDATE organization_setting
       SET currency = ?, timezone = ?, updatedAt = ?
       WHERE organizationId = ?`,
    )
    .run(currency, timezone, ts, orgId);

  return c.json({ ok: true, data: { currency, timezone } });
});

settingsRoutes.get("/members", requirePermission("settings.read"), (c) => {
  const orgId = c.get("orgId");

  const data = sqlite
    .prepare(
      `SELECT m.id,
              m.userId,
              m.role,
              u.name,
              u.email,
              mq.maxCustomers,
              (
                SELECT COUNT(*)
                FROM member_plan_scope mps
                WHERE mps.organizationId = m.organizationId
                  AND mps.memberId = m.id
              ) as planScopeCount,
              (
                SELECT COUNT(*)
                FROM member_server_scope mss
                WHERE mss.organizationId = m.organizationId
                  AND mss.memberId = m.id
              ) as serverScopeCount
       FROM member m
       INNER JOIN user u ON u.id = m.userId
       LEFT JOIN member_quota mq ON mq.memberId = m.id AND mq.organizationId = m.organizationId
       WHERE m.organizationId = ?
       ORDER BY m.createdAt ASC`,
    )
    .all(orgId);

  return c.json({ ok: true, data });
});

settingsRoutes.put("/members/:memberId/role", requirePermission("settings.update"), async (c) => {
  const orgId = c.get("orgId");
  const memberId = c.req.param("memberId");
  const body = await c.req.json<{ role: string }>();

  const role = body.role?.trim().toLowerCase();

  if (!role) {
    return c.json({ ok: false, message: "role es requerido" }, 400);
  }

  sqlite
    .prepare(
      `UPDATE member
       SET role = ?
       WHERE id = ? AND organizationId = ?`,
    )
    .run(role, memberId, orgId);

  return c.json({ ok: true });
});

settingsRoutes.put("/members/:memberId/quota", requirePermission("settings.update"), async (c) => {
  const orgId = c.get("orgId");
  const memberId = c.req.param("memberId");
  const body = await c.req.json<{ maxCustomers: number | null }>();
  const ts = now();

  sqlite
    .prepare(
      `INSERT INTO member_quota (id, organizationId, memberId, maxCustomers, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(organizationId, memberId)
       DO UPDATE SET maxCustomers = excluded.maxCustomers, updatedAt = excluded.updatedAt`,
    )
    .run(crypto.randomUUID(), orgId, memberId, body.maxCustomers ?? null, ts, ts);

  return c.json({ ok: true });
});

settingsRoutes.put("/members/:memberId/scopes", requirePermission("settings.update"), async (c) => {
  const orgId = c.get("orgId");
  const memberId = c.req.param("memberId");
  const body = await c.req.json<{ planIds?: string[]; serverIds?: string[] }>();
  const ts = now();
  const planIds = Array.isArray(body.planIds) ? Array.from(new Set(body.planIds)) : [];
  const serverIds = Array.isArray(body.serverIds)
    ? Array.from(new Set(body.serverIds))
    : [];

  sqlite.prepare("BEGIN").run();

  try {
    sqlite
      .prepare("DELETE FROM member_plan_scope WHERE organizationId = ? AND memberId = ?")
      .run(orgId, memberId);

    sqlite
      .prepare("DELETE FROM member_server_scope WHERE organizationId = ? AND memberId = ?")
      .run(orgId, memberId);

    const planInsert = sqlite.prepare(
      `INSERT INTO member_plan_scope (id, organizationId, memberId, planId, createdAt)
       VALUES (?, ?, ?, ?, ?)`,
    );
    const serverInsert = sqlite.prepare(
      `INSERT INTO member_server_scope (id, organizationId, memberId, serverId, createdAt)
       VALUES (?, ?, ?, ?, ?)`,
    );

    for (const planId of planIds) {
      planInsert.run(crypto.randomUUID(), orgId, memberId, planId, ts);
    }

    for (const serverId of serverIds) {
      serverInsert.run(crypto.randomUUID(), orgId, memberId, serverId, ts);
    }

    sqlite.prepare("COMMIT").run();
  } catch (error) {
    sqlite.prepare("ROLLBACK").run();
    throw error;
  }

  return c.json({ ok: true });
});

export default settingsRoutes;
