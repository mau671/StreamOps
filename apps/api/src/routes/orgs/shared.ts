import { auth } from "../../auth.js";
import { sqlite } from "../../db.js";
import { decryptAtRestIfNeeded } from "../../security/crypto.js";

export type Variables = {
  orgId: string;
  orgSlug: string;
  userId: string;
  memberId: string;
  memberRole: string;
};

export type OrgSettings = {
  currency: string;
  timezone: string;
};

export type PlanServerCandidate = {
  id: string;
  provider: "emby" | "jellyfin";
  name: string;
  baseUrl: string;
  apiToken: string | null;
  activeUsers: number;
};

type Permission =
  | "dashboard.read"
  | "customers.read"
  | "customers.read.own"
  | "customers.create"
  | "customers.update"
  | "customers.update.own"
  | "customers.delete"
  | "customers.delete.own"
  | "plans.read"
  | "plans.create"
  | "servers.read"
  | "servers.create"
  | "subscriptions.read"
  | "subscriptions.read.own"
  | "subscriptions.create"
  | "access.read"
  | "access.read.own"
  | "access.create"
  | "access.migrate"
  | "access.migrate.own"
  | "payments.read"
  | "payments.read.own"
  | "payments.create"
  | "payments.confirm"
  | "settings.read"
  | "settings.update";

const ROLE_PERMISSIONS: Record<string, Permission[]> = {
  owner: [
    "dashboard.read",
    "customers.read",
    "customers.create",
    "customers.update",
    "customers.delete",
    "plans.read",
    "plans.create",
    "servers.read",
    "servers.create",
    "subscriptions.read",
    "subscriptions.create",
    "access.read",
    "access.create",
    "access.migrate",
    "payments.read",
    "payments.create",
    "payments.confirm",
    "settings.read",
    "settings.update",
  ],
  admin: [
    "dashboard.read",
    "customers.read",
    "customers.create",
    "customers.update",
    "customers.delete",
    "plans.read",
    "plans.create",
    "servers.read",
    "servers.create",
    "subscriptions.read",
    "subscriptions.create",
    "access.read",
    "access.create",
    "access.migrate",
    "payments.read",
    "payments.create",
    "payments.confirm",
    "settings.read",
    "settings.update",
  ],
  member: [
    "dashboard.read",
    "customers.read",
    "plans.read",
    "servers.read",
    "subscriptions.read",
    "access.read",
    "payments.read",
    "settings.read",
  ],
  reseller: [
    "dashboard.read",
    "customers.read.own",
    "customers.create",
    "customers.update.own",
    "customers.delete.own",
    "plans.read",
    "servers.read",
    "subscriptions.read.own",
    "access.read.own",
    "access.create",
    "access.migrate.own",
    "payments.read.own",
    "settings.read",
  ],
};

export const now = () => Date.now();

function getTimeZoneParts(ms: number, timeZone: string) {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });

  const parts = formatter.formatToParts(new Date(ms));
  const get = (type: string) =>
    Number(parts.find((part) => part.type === type)?.value ?? 0);

  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    hour: get("hour"),
    minute: get("minute"),
    second: get("second"),
  };
}

function getTimeZoneOffsetMs(ms: number, timeZone: string) {
  const parts = getTimeZoneParts(ms, timeZone);
  const utcFromParts = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );

  return utcFromParts - ms;
}

function zonedTimeToUtc(parts: ReturnType<typeof getTimeZoneParts>, timeZone: string) {
  const utcGuess = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );
  const offset = getTimeZoneOffsetMs(utcGuess, timeZone);
  return utcGuess - offset;
}

export function addIntervalMs(startMs: number, unit: string, count: number, timeZone = "UTC") {
  const parts = getTimeZoneParts(startMs, timeZone);
  const date = new Date(
    Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour,
      parts.minute,
      parts.second,
    ),
  );

  if (unit === "day") {
    date.setUTCDate(date.getUTCDate() + count);
  } else if (unit === "week") {
    date.setUTCDate(date.getUTCDate() + 7 * count);
  } else if (unit === "month") {
    date.setUTCMonth(date.getUTCMonth() + count);
  } else if (unit === "year") {
    date.setUTCFullYear(date.getUTCFullYear() + count);
  }

  return zonedTimeToUtc(
    {
      year: date.getUTCFullYear(),
      month: date.getUTCMonth() + 1,
      day: date.getUTCDate(),
      hour: date.getUTCHours(),
      minute: date.getUTCMinutes(),
      second: date.getUTCSeconds(),
    },
    timeZone,
  );
}

function normalizeCode(input: string) {
  return input
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 32);
}

export function generatePlanCode(name: string) {
  const base = normalizeCode(name) || "plan";
  return `${base}-${Math.random().toString(36).slice(2, 6)}`;
}

export function ensureOrganizationSettings(orgId: string) {
  const row = sqlite
    .prepare(
      `SELECT currency, timezone
       FROM organization_setting
       WHERE organizationId = ?
       LIMIT 1`,
    )
    .get(orgId) as OrgSettings | undefined;

  if (row) {
    return row;
  }

  const ts = now();
  sqlite
    .prepare(
      `INSERT INTO organization_setting (organizationId, currency, timezone, createdAt, updatedAt)
       VALUES (?, 'USD', 'UTC', ?, ?)`,
    )
    .run(orgId, ts, ts);

  return {
    currency: "USD",
    timezone: "UTC",
  } satisfies OrgSettings;
}

export function expireSubscriptions(orgId: string) {
  const current = now();

  sqlite
    .prepare(
      `UPDATE subscription
       SET status = 'expired', updatedAt = ?
       WHERE organizationId = ?
         AND status IN ('trialing','active','past_due')
         AND currentPeriodEnd < ?`,
    )
    .run(current, orgId, current);

  sqlite
    .prepare(
      `UPDATE media_account
       SET status = 'disabled', updatedAt = ?
       WHERE organizationId = ?
         AND status = 'active'
         AND subscriptionId IN (
           SELECT id FROM subscription
           WHERE organizationId = ?
             AND status = 'expired'
             AND autoDisableOnExpiry = 1
         )`,
    )
    .run(current, orgId, orgId);
}

export function listEligiblePlanServers(orgId: string, planId: string) {
  const rows = sqlite
    .prepare(
      `SELECT s.id,
              s.provider,
              s.name,
              s.baseUrl,
              s.apiToken,
              COUNT(ma.id) as activeUsers
       FROM media_server s
       INNER JOIN plan_server ps
         ON ps.serverId = s.id
        AND ps.planId = ?
        AND ps.organizationId = s.organizationId
       LEFT JOIN media_account ma
         ON ma.serverId = s.id
        AND ma.organizationId = s.organizationId
        AND ma.status IN ('active','provisioning')
       WHERE s.organizationId = ?
         AND s.isActive = 1
       GROUP BY s.id
       ORDER BY activeUsers ASC, s.createdAt ASC`,
    )
    .all(planId, orgId) as PlanServerCandidate[];

  return rows.map((row) => ({
    ...row,
    apiToken: row.apiToken ? decryptAtRestIfNeeded(row.apiToken) : null,
  }));
}

export function pickServerForPlan(params: {
  orgId: string;
  planId: string;
  autoAssignLeastLoaded: boolean;
  requestedServerId?: string;
}) {
  const candidates = listEligiblePlanServers(params.orgId, params.planId);

  if (candidates.length === 0) {
    throw new Error("El plan no tiene servidores activos asociados.");
  }

  if (params.autoAssignLeastLoaded) {
    return candidates[0];
  }

  if (!params.requestedServerId) {
    throw new Error("Debes seleccionar un servidor para este plan.");
  }

  const selected = candidates.find((candidate) => candidate.id === params.requestedServerId);

  if (!selected) {
    throw new Error("El servidor seleccionado no está habilitado para este plan.");
  }

  return selected;
}

export function syncPlanServers(planId: string, orgId: string, serverIds: string[]) {
  const uniqueServerIds = Array.from(new Set(serverIds));
  const ts = now();

  sqlite
    .prepare("DELETE FROM plan_server WHERE planId = ? AND organizationId = ?")
    .run(planId, orgId);

  if (uniqueServerIds.length === 0) {
    return;
  }

  const insert = sqlite.prepare(
    `INSERT INTO plan_server (id, organizationId, planId, serverId, createdAt, updatedAt)
     VALUES (?, ?, ?, ?, ?, ?)`,
  );

  for (const serverId of uniqueServerIds) {
    insert.run(crypto.randomUUID(), orgId, planId, serverId, ts, ts);
  }
}

function cancelActiveSubscriptionsForCustomer(orgId: string, customerId: string, ts: number) {
  sqlite
    .prepare(
      `UPDATE subscription
       SET status = 'cancelled', cancelledAt = COALESCE(cancelledAt, ?), updatedAt = ?
       WHERE organizationId = ?
         AND customerId = ?
         AND status IN ('trialing','active','past_due')`,
    )
    .run(ts, ts, orgId, customerId);
}

export function createSubscription(params: {
  orgId: string;
  customerId: string;
  plan: {
    id: string;
    intervalUnit: string;
    intervalCount: number;
    trialDays: number | null;
    autoDisableOnExpiry: number;
  };
  startWithTrial?: boolean;
}) {
  const ts = now();
  const settings = ensureOrganizationSettings(params.orgId);
  const useTrial = Boolean(
    params.startWithTrial && params.plan.trialDays && params.plan.trialDays > 0,
  );
  const periodEnd = useTrial
    ? addIntervalMs(ts, "day", params.plan.trialDays ?? 0, settings.timezone)
    : addIntervalMs(ts, params.plan.intervalUnit, params.plan.intervalCount, settings.timezone);

  cancelActiveSubscriptionsForCustomer(params.orgId, params.customerId, ts);

  const subscriptionId = crypto.randomUUID();

  sqlite
    .prepare(
      `INSERT INTO subscription (
        id, organizationId, customerId, planId, status,
        startsAt, currentPeriodStart, currentPeriodEnd,
        autoDisableOnExpiry, createdAt, updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      subscriptionId,
      params.orgId,
      params.customerId,
      params.plan.id,
      useTrial ? "trialing" : "active",
      ts,
      ts,
      periodEnd,
      params.plan.autoDisableOnExpiry,
      ts,
      ts,
    );

  return {
    subscriptionId,
    status: useTrial ? "trialing" : "active",
  };
}

function getRolePermissions(role: string) {
  return ROLE_PERMISSIONS[role] ?? ROLE_PERMISSIONS.member;
}

export function hasPermission(role: string, permission: Permission) {
  return getRolePermissions(role).includes(permission);
}

export function hasAnyPermission(role: string, permissions: Permission[]) {
  return permissions.some((permission) => hasPermission(role, permission));
}

export function ownOnly(role: string, readPermission: Permission, ownPermission: Permission) {
  return !hasPermission(role, readPermission) && hasPermission(role, ownPermission);
}

export function requirePermission(permission: Permission) {
  return async (c: {
    get: (key: "memberRole") => string;
    json: (body: unknown, status?: number) => Response;
  }, next: () => Promise<void>) => {
    const role = c.get("memberRole");

    if (!hasPermission(role, permission)) {
      return c.json(
        {
          ok: false,
          errorCode: "FORBIDDEN",
          message: "No tienes permiso para esta acción.",
        },
        403,
      );
    }

    await next();
  };
}

export function requireAnyPermission(permissions: Permission[]) {
  return async (c: {
    get: (key: "memberRole") => string;
    json: (body: unknown, status?: number) => Response;
  }, next: () => Promise<void>) => {
    const role = c.get("memberRole");

    if (!hasAnyPermission(role, permissions)) {
      return c.json(
        {
          ok: false,
          errorCode: "FORBIDDEN",
          message: "No tienes permiso para esta acción.",
        },
        403,
      );
    }

    await next();
  };
}

export function validateMemberQuota(orgId: string, memberId: string, userId: string) {
  const quota = sqlite
    .prepare(
      `SELECT maxCustomers
       FROM member_quota
       WHERE organizationId = ? AND memberId = ?
       LIMIT 1`,
    )
    .get(orgId, memberId) as { maxCustomers: number | null } | undefined;

  if (!quota || quota.maxCustomers === null) {
    return;
  }

  const row = sqlite
    .prepare(
      `SELECT COUNT(*) as count
       FROM customer
       WHERE organizationId = ?
         AND createdByUserId = ?`,
    )
    .get(orgId, userId) as { count: number };

  if (row.count >= quota.maxCustomers) {
    throw new Error("Has alcanzado el límite de clientes asignado.");
  }
}

export function validatePlanScope(orgId: string, memberId: string, planId: string) {
  const count = sqlite
    .prepare(
      `SELECT COUNT(*) as count
       FROM member_plan_scope
       WHERE organizationId = ? AND memberId = ?`,
    )
    .get(orgId, memberId) as { count: number };

  if (count.count === 0) {
    throw new Error("No tienes planes autorizados para esta acción.");
  }

  const allowed = sqlite
    .prepare(
      `SELECT planId
       FROM member_plan_scope
       WHERE organizationId = ? AND memberId = ? AND planId = ?
       LIMIT 1`,
    )
    .get(orgId, memberId, planId) as { planId: string } | undefined;

  if (!allowed) {
    throw new Error("No tienes permiso para usar ese plan.");
  }
}

export function validateServerScope(orgId: string, memberId: string, serverId: string) {
  const count = sqlite
    .prepare(
      `SELECT COUNT(*) as count
       FROM member_server_scope
       WHERE organizationId = ? AND memberId = ?`,
    )
    .get(orgId, memberId) as { count: number };

  if (count.count === 0) {
    throw new Error("No tienes servidores autorizados para esta acción.");
  }

  const allowed = sqlite
    .prepare(
      `SELECT serverId
       FROM member_server_scope
       WHERE organizationId = ? AND memberId = ? AND serverId = ?
       LIMIT 1`,
    )
    .get(orgId, memberId, serverId) as { serverId: string } | undefined;

  if (!allowed) {
    throw new Error("No tienes permiso para usar ese servidor.");
  }
}

export function canAccessCustomer(
  orgId: string,
  userId: string,
  role: string,
  customerId: string,
  allowReadAllPermission: Permission,
  allowReadOwnPermission: Permission,
) {
  if (hasPermission(role, allowReadAllPermission)) {
    return true;
  }

  if (!hasPermission(role, allowReadOwnPermission)) {
    return false;
  }

  const row = sqlite
    .prepare(
      `SELECT id
       FROM customer
       WHERE id = ? AND organizationId = ? AND createdByUserId = ?
       LIMIT 1`,
    )
    .get(customerId, orgId, userId) as { id: string } | undefined;

  return Boolean(row);
}

export async function requireOrgAccess(c: {
  req: { raw: { headers: Headers } };
  set: (key: "orgId" | "orgSlug" | "userId" | "memberId" | "memberRole", value: string) => void;
  json: (body: unknown, status?: number) => Response;
}, next: () => Promise<void>) {
  const getSession = (auth as {
    api?: {
      getSession?: (args: {
        headers: Headers;
      }) => Promise<
        | {
            session: { userId: string; activeOrganizationId?: string | null };
          }
        | null
      >;
    };
  }).api?.getSession;

  if (!getSession) {
    return c.json({ ok: false, message: "Auth session API no disponible" }, 500);
  }

  const sessionResult = await getSession({ headers: c.req.raw.headers });
  const userId = sessionResult?.session?.userId;
  const activeOrganizationId = sessionResult?.session?.activeOrganizationId;

  if (!userId) {
    return c.json({ ok: false, errorCode: "AUTH_REQUIRED", message: "No autenticado" }, 401);
  }

  if (!activeOrganizationId) {
    return c.json(
      {
        ok: false,
        errorCode: "ORG_REQUIRED",
        message: "No hay organización activa en tu sesión.",
      },
      409,
    );
  }

  const membership = sqlite
    .prepare(
      `SELECT m.id as memberId, m.role, o.id as orgId, o.slug as orgSlug
       FROM member m
       INNER JOIN organization o ON o.id = m.organizationId
       WHERE m.organizationId = ? AND m.userId = ?
       LIMIT 1`,
    )
    .get(activeOrganizationId, userId) as
    | {
        memberId: string;
        role: string;
        orgId: string;
        orgSlug: string;
      }
    | undefined;

  if (!membership) {
    return c.json(
      {
        ok: false,
        errorCode: "FORBIDDEN",
        message: "No perteneces a la organización activa.",
      },
      403,
    );
  }

  c.set("orgId", membership.orgId);
  c.set("orgSlug", membership.orgSlug);
  c.set("userId", userId);
  c.set("memberId", membership.memberId);
  c.set("memberRole", membership.role);

  await next();
}
