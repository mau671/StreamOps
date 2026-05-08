# ESTRUCTURA.md

Propuesta de **schema SQL (SQLite)** para dejar el panel listo para:
- Multi-tenant por organizaciones (Better Auth)
- Gestión de servidores Emby/Jellyfin
- Clientes
- Planes altamente configurables
- Suscripciones y renovación manual
- Desactivación automática al vencer
- Cola de aprovisionamiento para sincronizar con Emby/Jellyfin

> Nota: esto está pensado para SQLite (actual stack del proyecto). Si luego migras a Postgres, el modelo se mantiene casi igual.

---

## 1) Entidades de Auth/Organizaciones (Better Auth)

Estas tablas ya las gestiona Better Auth + plugin organization:
- `user`
- `session` (incluye `activeOrganizationId`)
- `account`
- `verification`
- `organization`
- `member`
- `invitation`

No se redefinen aquí para evitar drift con `auth generate`.

---

## 2) Dominio del panel (DDL)

```sql
PRAGMA foreign_keys = ON;

-- =========================
-- 2.1 Catálogos base
-- =========================

CREATE TABLE IF NOT EXISTS media_server (
  id TEXT PRIMARY KEY,
  organizationId TEXT NOT NULL,
  provider TEXT NOT NULL CHECK (provider IN ('emby','jellyfin')),
  name TEXT NOT NULL,
  baseUrl TEXT NOT NULL,
  isActive INTEGER NOT NULL DEFAULT 1 CHECK (isActive IN (0,1)),
  timezone TEXT NOT NULL DEFAULT 'UTC',
  maxSlots INTEGER,
  metadata TEXT,
  createdAt INTEGER NOT NULL,
  updatedAt INTEGER NOT NULL,
  FOREIGN KEY (organizationId) REFERENCES organization(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS media_server_org_idx ON media_server (organizationId);
CREATE UNIQUE INDEX IF NOT EXISTS media_server_org_name_uidx ON media_server (organizationId, name);

CREATE TABLE IF NOT EXISTS media_server_secret (
  id TEXT PRIMARY KEY,
  serverId TEXT NOT NULL,
  authType TEXT NOT NULL CHECK (authType IN ('token','apikey','userpass')),
  encryptedToken TEXT,
  encryptedApiKey TEXT,
  encryptedUsername TEXT,
  encryptedPassword TEXT,
  rotatedAt INTEGER,
  createdAt INTEGER NOT NULL,
  FOREIGN KEY (serverId) REFERENCES media_server(id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS media_server_secret_server_uidx ON media_server_secret (serverId);


-- =========================
-- 2.2 Clientes
-- =========================

CREATE TABLE IF NOT EXISTS customer (
  id TEXT PRIMARY KEY,
  organizationId TEXT NOT NULL,
  fullName TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  externalRef TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','blocked','archived')),
  notes TEXT,
  createdAt INTEGER NOT NULL,
  updatedAt INTEGER NOT NULL,
  FOREIGN KEY (organizationId) REFERENCES organization(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS customer_org_idx ON customer (organizationId);
CREATE INDEX IF NOT EXISTS customer_org_email_idx ON customer (organizationId, email);


-- =========================
-- 2.3 Planes (muy configurables)
-- =========================

CREATE TABLE IF NOT EXISTS plan (
  id TEXT PRIMARY KEY,
  organizationId TEXT NOT NULL,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  isActive INTEGER NOT NULL DEFAULT 1 CHECK (isActive IN (0,1)),
  createdAt INTEGER NOT NULL,
  updatedAt INTEGER NOT NULL,
  FOREIGN KEY (organizationId) REFERENCES organization(id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS plan_org_code_uidx ON plan (organizationId, code);
CREATE INDEX IF NOT EXISTS plan_org_idx ON plan (organizationId);

-- Versionado del plan para cambios sin romper suscripciones históricas
CREATE TABLE IF NOT EXISTS plan_version (
  id TEXT PRIMARY KEY,
  planId TEXT NOT NULL,
  versionNumber INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD',
  priceCents INTEGER NOT NULL DEFAULT 0,

  -- Ciclo base
  intervalUnit TEXT NOT NULL CHECK (intervalUnit IN ('day','week','month','year')),
  intervalCount INTEGER NOT NULL DEFAULT 1,

  -- Trial / demo
  trialEnabled INTEGER NOT NULL DEFAULT 0 CHECK (trialEnabled IN (0,1)),
  trialDays INTEGER,

  -- Políticas de expiración
  graceDays INTEGER NOT NULL DEFAULT 0,
  autoDisableOnExpiry INTEGER NOT NULL DEFAULT 1 CHECK (autoDisableOnExpiry IN (0,1)),
  autoDeleteOnExpiry INTEGER NOT NULL DEFAULT 0 CHECK (autoDeleteOnExpiry IN (0,1)),

  -- Límite opcional de perfiles/usuarios/sesiones concurrentes
  maxUsers INTEGER,
  maxConcurrentStreams INTEGER,

  -- Config extra libre (json)
  configJson TEXT,

  isPublished INTEGER NOT NULL DEFAULT 0 CHECK (isPublished IN (0,1)),
  createdAt INTEGER NOT NULL,
  FOREIGN KEY (planId) REFERENCES plan(id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS plan_version_uidx ON plan_version (planId, versionNumber);
CREATE INDEX IF NOT EXISTS plan_version_plan_idx ON plan_version (planId, isPublished);

-- Features flexibles por versión de plan
CREATE TABLE IF NOT EXISTS plan_feature (
  id TEXT PRIMARY KEY,
  planVersionId TEXT NOT NULL,
  key TEXT NOT NULL,
  valueType TEXT NOT NULL CHECK (valueType IN ('boolean','number','string','json')),
  valueBoolean INTEGER,
  valueNumber REAL,
  valueString TEXT,
  valueJson TEXT,
  createdAt INTEGER NOT NULL,
  FOREIGN KEY (planVersionId) REFERENCES plan_version(id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS plan_feature_uidx ON plan_feature (planVersionId, key);


-- =========================
-- 2.4 Suscripciones
-- =========================

CREATE TABLE IF NOT EXISTS subscription (
  id TEXT PRIMARY KEY,
  organizationId TEXT NOT NULL,
  customerId TEXT NOT NULL,
  planId TEXT NOT NULL,
  planVersionId TEXT NOT NULL,

  status TEXT NOT NULL CHECK (status IN (
    'draft',
    'trialing',
    'active',
    'past_due',
    'paused',
    'expired',
    'cancelled'
  )),

  startsAt INTEGER NOT NULL,
  currentPeriodStart INTEGER NOT NULL,
  currentPeriodEnd INTEGER NOT NULL,

  cancelAtPeriodEnd INTEGER NOT NULL DEFAULT 0 CHECK (cancelAtPeriodEnd IN (0,1)),
  cancelledAt INTEGER,

  -- Snapshot económico para auditoría
  currency TEXT NOT NULL,
  priceCents INTEGER NOT NULL,

  -- Flags de automatización
  autoDisableOnExpiry INTEGER NOT NULL DEFAULT 1 CHECK (autoDisableOnExpiry IN (0,1)),
  autoDeleteOnExpiry INTEGER NOT NULL DEFAULT 0 CHECK (autoDeleteOnExpiry IN (0,1)),

  metadata TEXT,
  createdAt INTEGER NOT NULL,
  updatedAt INTEGER NOT NULL,

  FOREIGN KEY (organizationId) REFERENCES organization(id) ON DELETE CASCADE,
  FOREIGN KEY (customerId) REFERENCES customer(id) ON DELETE CASCADE,
  FOREIGN KEY (planId) REFERENCES plan(id) ON DELETE RESTRICT,
  FOREIGN KEY (planVersionId) REFERENCES plan_version(id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS subscription_org_idx ON subscription (organizationId);
CREATE INDEX IF NOT EXISTS subscription_customer_idx ON subscription (customerId, status);
CREATE INDEX IF NOT EXISTS subscription_expiry_idx ON subscription (status, currentPeriodEnd);

CREATE TABLE IF NOT EXISTS subscription_event (
  id TEXT PRIMARY KEY,
  subscriptionId TEXT NOT NULL,
  eventType TEXT NOT NULL CHECK (eventType IN (
    'created','renewed','plan_changed','paused','resumed','expired','cancelled',
    'payment_marked','payment_reverted','access_disabled','access_enabled'
  )),
  payload TEXT,
  actorType TEXT NOT NULL DEFAULT 'system' CHECK (actorType IN ('system','user')),
  actorUserId TEXT,
  createdAt INTEGER NOT NULL,
  FOREIGN KEY (subscriptionId) REFERENCES subscription(id) ON DELETE CASCADE,
  FOREIGN KEY (actorUserId) REFERENCES user(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS subscription_event_sub_idx ON subscription_event (subscriptionId, createdAt);


-- =========================
-- 2.5 Pagos manuales
-- =========================

CREATE TABLE IF NOT EXISTS manual_payment (
  id TEXT PRIMARY KEY,
  organizationId TEXT NOT NULL,
  customerId TEXT NOT NULL,
  subscriptionId TEXT,

  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','confirmed','voided')),

  amountCents INTEGER NOT NULL,
  currency TEXT NOT NULL,
  method TEXT NOT NULL CHECK (method IN ('cash','bank_transfer','zelle','paypal','other')),
  reference TEXT,
  notes TEXT,

  paidAt INTEGER,
  confirmedAt INTEGER,
  confirmedByUserId TEXT,

  createdAt INTEGER NOT NULL,
  updatedAt INTEGER NOT NULL,

  FOREIGN KEY (organizationId) REFERENCES organization(id) ON DELETE CASCADE,
  FOREIGN KEY (customerId) REFERENCES customer(id) ON DELETE CASCADE,
  FOREIGN KEY (subscriptionId) REFERENCES subscription(id) ON DELETE SET NULL,
  FOREIGN KEY (confirmedByUserId) REFERENCES user(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS manual_payment_org_idx ON manual_payment (organizationId, status);
CREATE INDEX IF NOT EXISTS manual_payment_customer_idx ON manual_payment (customerId, createdAt);

-- Aplicación de pago a períodos concretos
CREATE TABLE IF NOT EXISTS payment_allocation (
  id TEXT PRIMARY KEY,
  paymentId TEXT NOT NULL,
  subscriptionId TEXT NOT NULL,
  amountCents INTEGER NOT NULL,
  periodStart INTEGER NOT NULL,
  periodEnd INTEGER NOT NULL,
  createdAt INTEGER NOT NULL,
  FOREIGN KEY (paymentId) REFERENCES manual_payment(id) ON DELETE CASCADE,
  FOREIGN KEY (subscriptionId) REFERENCES subscription(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS payment_allocation_payment_idx ON payment_allocation (paymentId);
CREATE INDEX IF NOT EXISTS payment_allocation_sub_idx ON payment_allocation (subscriptionId);


-- =========================
-- 2.6 Acceso en Emby/Jellyfin
-- =========================

CREATE TABLE IF NOT EXISTS media_account (
  id TEXT PRIMARY KEY,
  organizationId TEXT NOT NULL,
  serverId TEXT NOT NULL,
  customerId TEXT NOT NULL,

  provider TEXT NOT NULL CHECK (provider IN ('emby','jellyfin')),
  remoteUserId TEXT,      -- id del usuario en Emby/Jellyfin
  username TEXT NOT NULL,

  status TEXT NOT NULL CHECK (status IN ('provisioning','active','disabled','deleted','error')),
  lastSyncAt INTEGER,
  lastError TEXT,

  createdAt INTEGER NOT NULL,
  updatedAt INTEGER NOT NULL,

  FOREIGN KEY (organizationId) REFERENCES organization(id) ON DELETE CASCADE,
  FOREIGN KEY (serverId) REFERENCES media_server(id) ON DELETE CASCADE,
  FOREIGN KEY (customerId) REFERENCES customer(id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS media_account_server_username_uidx ON media_account (serverId, username);
CREATE INDEX IF NOT EXISTS media_account_customer_idx ON media_account (customerId, status);

-- Relación explícita entre suscripción y cuentas en servidores (1 suscripción puede impactar N cuentas)
CREATE TABLE IF NOT EXISTS subscription_access (
  id TEXT PRIMARY KEY,
  subscriptionId TEXT NOT NULL,
  mediaAccountId TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0,1)),
  enabledAt INTEGER,
  disabledAt INTEGER,
  disableReason TEXT,
  createdAt INTEGER NOT NULL,
  updatedAt INTEGER NOT NULL,
  FOREIGN KEY (subscriptionId) REFERENCES subscription(id) ON DELETE CASCADE,
  FOREIGN KEY (mediaAccountId) REFERENCES media_account(id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS subscription_access_uidx ON subscription_access (subscriptionId, mediaAccountId);


-- =========================
-- 2.7 Cola de jobs (automatización)
-- =========================

CREATE TABLE IF NOT EXISTS provisioning_job (
  id TEXT PRIMARY KEY,
  organizationId TEXT NOT NULL,
  serverId TEXT,
  customerId TEXT,
  subscriptionId TEXT,
  mediaAccountId TEXT,

  jobType TEXT NOT NULL CHECK (jobType IN (
    'create_user',
    'disable_user',
    'enable_user',
    'delete_user',
    'update_policy',
    'sync_user'
  )),

  payload TEXT,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','processing','done','failed','cancelled')),
  runAfter INTEGER,
  attempts INTEGER NOT NULL DEFAULT 0,
  maxAttempts INTEGER NOT NULL DEFAULT 5,
  lastError TEXT,

  createdAt INTEGER NOT NULL,
  updatedAt INTEGER NOT NULL,

  FOREIGN KEY (organizationId) REFERENCES organization(id) ON DELETE CASCADE,
  FOREIGN KEY (serverId) REFERENCES media_server(id) ON DELETE SET NULL,
  FOREIGN KEY (customerId) REFERENCES customer(id) ON DELETE SET NULL,
  FOREIGN KEY (subscriptionId) REFERENCES subscription(id) ON DELETE SET NULL,
  FOREIGN KEY (mediaAccountId) REFERENCES media_account(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS provisioning_job_queue_idx ON provisioning_job (status, runAfter);
CREATE INDEX IF NOT EXISTS provisioning_job_org_idx ON provisioning_job (organizationId, createdAt);

CREATE TABLE IF NOT EXISTS provisioning_job_attempt (
  id TEXT PRIMARY KEY,
  jobId TEXT NOT NULL,
  attemptNumber INTEGER NOT NULL,
  requestSnapshot TEXT,
  responseSnapshot TEXT,
  errorMessage TEXT,
  createdAt INTEGER NOT NULL,
  FOREIGN KEY (jobId) REFERENCES provisioning_job(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS provisioning_job_attempt_idx ON provisioning_job_attempt (jobId, attemptNumber);


-- =========================
-- 2.8 Tareas programadas
-- =========================

CREATE TABLE IF NOT EXISTS scheduled_task (
  id TEXT PRIMARY KEY,
  organizationId TEXT,
  taskType TEXT NOT NULL CHECK (taskType IN ('expire_subscriptions','reconcile_access','sync_servers')),
  cronExpr TEXT,
  isEnabled INTEGER NOT NULL DEFAULT 1 CHECK (isEnabled IN (0,1)),
  lastRunAt INTEGER,
  nextRunAt INTEGER,
  lastStatus TEXT CHECK (lastStatus IN ('ok','failed')),
  lastError TEXT,
  createdAt INTEGER NOT NULL,
  updatedAt INTEGER NOT NULL,
  FOREIGN KEY (organizationId) REFERENCES organization(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS scheduled_task_next_idx ON scheduled_task (isEnabled, nextRunAt);


-- =========================
-- 2.9 Vistas útiles
-- =========================

CREATE VIEW IF NOT EXISTS v_subscription_effective_status AS
SELECT
  s.*,
  CASE
    WHEN s.status IN ('cancelled','expired') THEN s.status
    WHEN s.currentPeriodEnd < (CAST(unixepoch('subsecond') * 1000 AS INTEGER)) THEN 'expired'
    ELSE s.status
  END AS effectiveStatus
FROM subscription s;
```

---

## 3) SQL operativo para vencimientos automáticos

> Esto lo ejecuta un worker/cron (no trigger), por ejemplo cada 5-10 minutos.

```sql
-- 1) Marcar suscripciones vencidas
UPDATE subscription
SET
  status = 'expired',
  updatedAt = CAST(unixepoch('subsecond') * 1000 AS INTEGER)
WHERE status IN ('trialing','active','past_due')
  AND currentPeriodEnd < CAST(unixepoch('subsecond') * 1000 AS INTEGER);

-- 2) Encolar desactivación para accesos ligados a suscripciones vencidas
INSERT INTO provisioning_job (
  id,
  organizationId,
  serverId,
  customerId,
  subscriptionId,
  mediaAccountId,
  jobType,
  payload,
  status,
  runAfter,
  attempts,
  maxAttempts,
  createdAt,
  updatedAt
)
SELECT
  lower(hex(randomblob(16))),
  s.organizationId,
  ma.serverId,
  ma.customerId,
  s.id,
  ma.id,
  'disable_user',
  json_object('reason','subscription_expired'),
  'queued',
  CAST(unixepoch('subsecond') * 1000 AS INTEGER),
  0,
  5,
  CAST(unixepoch('subsecond') * 1000 AS INTEGER),
  CAST(unixepoch('subsecond') * 1000 AS INTEGER)
FROM subscription s
JOIN subscription_access sa ON sa.subscriptionId = s.id AND sa.enabled = 1
JOIN media_account ma ON ma.id = sa.mediaAccountId
WHERE s.status = 'expired';
```

---

## 4) Flujo de renovación manual recomendado

1. Crear `manual_payment` en `pending`.
2. Operador confirma pago (`status='confirmed'`, `confirmedAt`, `confirmedByUserId`).
3. Insertar `payment_allocation`.
4. Extender `subscription.currentPeriodEnd` según `plan_version.intervalUnit/intervalCount`.
5. Si estaba vencida, pasar a `active`.
6. Encolar job `enable_user` si aplica.
7. Registrar `subscription_event`.

---

## 5) Integración Emby/Jellyfin (listo para worker)

Con este modelo, el worker solo necesita consumir `provisioning_job` y ejecutar API del proveedor:
- `create_user`
- `disable_user`
- `enable_user`
- `delete_user`
- `update_policy`

Guardar resultados en:
- `media_account.lastSyncAt`, `media_account.lastError`
- `provisioning_job.status`, `attempts`, `lastError`
- `provisioning_job_attempt` para auditoría

---

## 6) Reglas clave de negocio (recomendadas)

- Todo dato de negocio debe filtrar por `organizationId`.
- Slug de organización público en URL; acceso siempre validado por membresía.
- No borrar hard-delete en producción sin auditoría (preferir estado `archived` donde aplique).
- Planes versionados: no editar reglas activas en caliente sin crear `plan_version` nueva.
- `autoDisableOnExpiry` en suscripción decide si se encola `disable_user` al vencer.
- `trialDays` permite plan demo (ej. 3 días) sin flujos especiales externos.

---

## 7) Siguiente paso técnico sugerido

Crear migraciones de dominio en `apps/api/drizzle` basadas en este diseño y exponer endpoints por módulos:
- `/customers`
- `/plans` + `/plan-versions`
- `/subscriptions`
- `/manual-payments`
- `/servers`
- `/provisioning-jobs`

Con eso el panel queda listo para operar manualmente pagos y automatizar el ciclo de vida de accesos Emby/Jellyfin.
