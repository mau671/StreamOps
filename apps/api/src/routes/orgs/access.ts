import { Hono } from "hono";
import { sqlite } from "../../db.js";
import { createRemoteUserOnServer } from "../../media-providers.js";
import { decryptAtRestIfNeeded } from "../../security/crypto.js";
import {
  canAccessCustomer,
  now,
  ownOnly,
  requireAnyPermission,
  requirePermission,
  type Variables,
  validateServerScope,
} from "./shared.js";

const accessRoutes = new Hono<{ Variables: Variables }>();

accessRoutes.get("/", requireAnyPermission(["access.read", "access.read.own"]), (c) => {
  const orgId = c.get("orgId");
  const userId = c.get("userId");
  const memberRole = c.get("memberRole");
  const onlyOwn = ownOnly(memberRole, "access.read", "access.read.own");

  const data = sqlite
    .prepare(
      `SELECT ma.id, ma.username, ma.status, ma.provider,
              COALESCE(c.username, c.fullName) as customerName,
              s.name as serverName,
              sub.status as subscriptionStatus,
              sub.currentPeriodEnd
       FROM media_account ma
       INNER JOIN customer c ON c.id = ma.customerId
       INNER JOIN media_server s ON s.id = ma.serverId
       LEFT JOIN subscription sub ON sub.id = ma.subscriptionId
       WHERE ma.organizationId = ?
         AND (? = 0 OR c.createdByUserId = ?)
       ORDER BY ma.createdAt DESC`,
    )
    .all(orgId, onlyOwn ? 1 : 0, userId);

  return c.json({ ok: true, data });
});

accessRoutes.post("/", requirePermission("access.create"), async (c) => {
  const orgId = c.get("orgId");
  const userId = c.get("userId");
  const memberId = c.get("memberId");
  const memberRole = c.get("memberRole");
  const body = await c.req.json<{
    customerId: string;
    serverId: string;
    subscriptionId?: string;
    username: string;
  }>();

  if (memberRole === "reseller") {
    validateServerScope(orgId, memberId, body.serverId);
  }

  const server = sqlite
    .prepare("SELECT id, provider FROM media_server WHERE id = ? AND organizationId = ?")
    .get(body.serverId, orgId) as
    | { id: string; provider: "emby" | "jellyfin" }
    | undefined;

  if (!server) {
    return c.json({ ok: false, message: "Servidor no encontrado" }, 404);
  }

  const customer = sqlite
    .prepare("SELECT id FROM customer WHERE id = ? AND organizationId = ?")
    .get(body.customerId, orgId) as { id: string } | undefined;

  if (!customer) {
    return c.json({ ok: false, message: "Cliente no encontrado" }, 404);
  }

  const canUseCustomer = canAccessCustomer(
    orgId,
    userId,
    memberRole,
    body.customerId,
    "customers.read",
    "customers.read.own",
  );

  if (!canUseCustomer) {
    return c.json(
      {
        ok: false,
        errorCode: "FORBIDDEN",
        message: "No puedes operar accesos para este cliente.",
      },
      403,
    );
  }

  const id = crypto.randomUUID();
  const ts = now();

  sqlite
    .prepare(
      `INSERT INTO media_account (
        id, organizationId, serverId, customerId, subscriptionId, provider,
        username, status, createdAt, updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`,
    )
    .run(
      id,
      orgId,
      body.serverId,
      body.customerId,
      body.subscriptionId ?? null,
      server.provider,
      body.username.trim(),
      ts,
      ts,
    );

  return c.json({ ok: true, id });
});

accessRoutes.post(
  "/:mediaAccountId/migrate",
  requireAnyPermission(["access.migrate", "access.migrate.own"]),
  async (c) => {
    const orgId = c.get("orgId");
    const userId = c.get("userId");
    const memberId = c.get("memberId");
    const memberRole = c.get("memberRole");
    const mediaAccountId = c.req.param("mediaAccountId");
    const body = await c.req.json<{ targetServerId: string; keepSourceActive?: boolean }>();

    const source = sqlite
      .prepare(
        `SELECT ma.id,
                ma.customerId,
                ma.subscriptionId,
                ma.username,
                ma.provider,
                ma.serverId,
                c.password as customerPassword
         FROM media_account ma
         INNER JOIN customer c ON c.id = ma.customerId
         WHERE ma.id = ? AND ma.organizationId = ?
         LIMIT 1`,
      )
      .get(mediaAccountId, orgId) as
      | {
          id: string;
          customerId: string;
          subscriptionId: string | null;
          username: string;
          provider: "emby" | "jellyfin";
          serverId: string;
          customerPassword: string | null;
        }
      | undefined;

    if (!source) {
      return c.json({ ok: false, message: "Acceso no encontrado." }, 404);
    }

    const canMigrate = canAccessCustomer(
      orgId,
      userId,
      memberRole,
      source.customerId,
      "access.migrate",
      "access.migrate.own",
    );

    if (!canMigrate) {
      return c.json(
        {
          ok: false,
          errorCode: "FORBIDDEN",
          message: "No puedes migrar este acceso.",
        },
        403,
      );
    }

    if (memberRole === "reseller") {
      validateServerScope(orgId, memberId, body.targetServerId);
    }

    const targetServer = sqlite
      .prepare(
        `SELECT id, provider, name, baseUrl, apiToken
         FROM media_server
         WHERE id = ? AND organizationId = ? AND isActive = 1
         LIMIT 1`,
      )
      .get(body.targetServerId, orgId) as
      | {
          id: string;
          provider: "emby" | "jellyfin";
          name: string;
          baseUrl: string;
          apiToken: string | null;
        }
      | undefined;

    if (!targetServer) {
      return c.json({ ok: false, message: "Servidor destino no encontrado." }, 404);
    }

    const plainPassword = decryptAtRestIfNeeded(source.customerPassword);

    if (!plainPassword) {
      return c.json(
        {
          ok: false,
          message: "No hay contraseña disponible para migrar la cuenta.",
        },
        400,
      );
    }

    const created = await createRemoteUserOnServer({
      server: {
        provider: targetServer.provider,
        name: targetServer.name,
        baseUrl: targetServer.baseUrl,
        apiToken: targetServer.apiToken ? decryptAtRestIfNeeded(targetServer.apiToken) : null,
      },
      username: source.username,
      password: plainPassword,
    });

    const ts = now();
    sqlite.prepare("BEGIN").run();

    try {
      const newMediaAccountId = crypto.randomUUID();

      sqlite
        .prepare(
          `INSERT INTO media_account (
            id, organizationId, serverId, customerId, subscriptionId, provider,
            username, remoteUserId, status, createdAt, updatedAt
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`,
        )
        .run(
          newMediaAccountId,
          orgId,
          targetServer.id,
          source.customerId,
          source.subscriptionId,
          targetServer.provider,
          source.username,
          created.remoteUserId,
          ts,
          ts,
        );

      if (body.keepSourceActive !== true) {
        sqlite
          .prepare(
            `UPDATE media_account
             SET status = 'disabled', updatedAt = ?
             WHERE id = ? AND organizationId = ?`,
          )
          .run(ts, source.id, orgId);
      }

      sqlite.prepare("COMMIT").run();

      return c.json({ ok: true, data: { mediaAccountId: newMediaAccountId } });
    } catch (error) {
      sqlite.prepare("ROLLBACK").run();
      throw error;
    }
  },
);

export default accessRoutes;
