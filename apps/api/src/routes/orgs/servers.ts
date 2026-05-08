import { Hono } from "hono";
import { sqlite } from "../../db.js";
import { encryptAtRest } from "../../security/crypto.js";
import { now, requirePermission, type Variables } from "./shared.js";

const serverRoutes = new Hono<{ Variables: Variables }>();

serverRoutes.get("/", requirePermission("servers.read"), (c) => {
  const orgId = c.get("orgId");
  const data = sqlite
    .prepare(
      `SELECT id, provider, name, baseUrl, isActive, createdAt
       FROM media_server
       WHERE organizationId = ?
       ORDER BY createdAt DESC`,
    )
    .all(orgId);

  return c.json({ ok: true, data });
});

serverRoutes.post("/", requirePermission("servers.create"), async (c) => {
  const orgId = c.get("orgId");
  const body = await c.req.json<{
    provider: "emby" | "jellyfin";
    name: string;
    baseUrl: string;
    apiToken?: string;
  }>();

  if (!body.provider || !body.name?.trim() || !body.baseUrl?.trim()) {
    return c.json({ ok: false, message: "provider, name y baseUrl son requeridos" }, 400);
  }

  const id = crypto.randomUUID();
  const ts = now();

  sqlite
    .prepare(
      `INSERT INTO media_server (id, organizationId, provider, name, baseUrl, apiToken, isActive, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`,
    )
    .run(
      id,
      orgId,
      body.provider,
      body.name.trim(),
      body.baseUrl.trim(),
      body.apiToken ? encryptAtRest(body.apiToken) : null,
      ts,
      ts,
    );

  return c.json({ ok: true, id });
});

export default serverRoutes;
