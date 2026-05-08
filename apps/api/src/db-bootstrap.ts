import { sqlite } from "./db.js";

function ensureColumn(table: string, column: string, definition: string) {
  const columns = sqlite
    .prepare(`PRAGMA table_info(${table})`)
    .all() as Array<{ name: string }>;

  const exists = columns.some((entry) => entry.name === column);

  if (!exists) {
    sqlite.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition};`);
  }
}

export function ensureAppSchema() {
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS organization_setting (
      organizationId TEXT PRIMARY KEY,
      currency TEXT NOT NULL DEFAULT 'USD',
      timezone TEXT NOT NULL DEFAULT 'UTC',
      createdAt INTEGER NOT NULL,
      updatedAt INTEGER NOT NULL,
      FOREIGN KEY (organizationId) REFERENCES organization(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS customer (
      id TEXT PRIMARY KEY,
      organizationId TEXT NOT NULL,
      createdByUserId TEXT,
      fullName TEXT NOT NULL,
      username TEXT,
      email TEXT,
      password TEXT,
      status TEXT NOT NULL DEFAULT 'active',
      createdAt INTEGER NOT NULL,
      updatedAt INTEGER NOT NULL,
      FOREIGN KEY (organizationId) REFERENCES organization(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS customer_org_idx ON customer (organizationId);

    CREATE TABLE IF NOT EXISTS plan (
      id TEXT PRIMARY KEY,
      organizationId TEXT NOT NULL,
      code TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT,
      priceCents INTEGER NOT NULL DEFAULT 0,
      currency TEXT NOT NULL DEFAULT 'USD',
      intervalUnit TEXT NOT NULL CHECK (intervalUnit IN ('day','week','month','year')),
      intervalCount INTEGER NOT NULL DEFAULT 1,
      trialDays INTEGER,
      graceDays INTEGER NOT NULL DEFAULT 0,
      autoDisableOnExpiry INTEGER NOT NULL DEFAULT 1,
      maxUsers INTEGER,
      maxConcurrentStreams INTEGER,
      featuresJson TEXT,
      autoAssignLeastLoaded INTEGER NOT NULL DEFAULT 0,
      isActive INTEGER NOT NULL DEFAULT 1,
      createdAt INTEGER NOT NULL,
      updatedAt INTEGER NOT NULL,
      FOREIGN KEY (organizationId) REFERENCES organization(id) ON DELETE CASCADE
    );
    CREATE UNIQUE INDEX IF NOT EXISTS plan_org_code_uidx ON plan (organizationId, code);

    CREATE TABLE IF NOT EXISTS subscription (
      id TEXT PRIMARY KEY,
      organizationId TEXT NOT NULL,
      customerId TEXT NOT NULL,
      planId TEXT NOT NULL,
      status TEXT NOT NULL,
      startsAt INTEGER NOT NULL,
      currentPeriodStart INTEGER NOT NULL,
      currentPeriodEnd INTEGER NOT NULL,
      autoDisableOnExpiry INTEGER NOT NULL DEFAULT 1,
      cancelledAt INTEGER,
      metadata TEXT,
      createdAt INTEGER NOT NULL,
      updatedAt INTEGER NOT NULL,
      FOREIGN KEY (organizationId) REFERENCES organization(id) ON DELETE CASCADE,
      FOREIGN KEY (customerId) REFERENCES customer(id) ON DELETE CASCADE,
      FOREIGN KEY (planId) REFERENCES plan(id) ON DELETE RESTRICT
    );
    CREATE INDEX IF NOT EXISTS subscription_org_idx ON subscription (organizationId);
    CREATE INDEX IF NOT EXISTS subscription_expiry_idx ON subscription (organizationId, status, currentPeriodEnd);

    CREATE TABLE IF NOT EXISTS media_server (
      id TEXT PRIMARY KEY,
      organizationId TEXT NOT NULL,
      provider TEXT NOT NULL CHECK (provider IN ('emby','jellyfin')),
      name TEXT NOT NULL,
      baseUrl TEXT NOT NULL,
      apiToken TEXT,
      isActive INTEGER NOT NULL DEFAULT 1,
      createdAt INTEGER NOT NULL,
      updatedAt INTEGER NOT NULL,
      FOREIGN KEY (organizationId) REFERENCES organization(id) ON DELETE CASCADE
    );
    CREATE UNIQUE INDEX IF NOT EXISTS media_server_org_name_uidx ON media_server (organizationId, name);

    CREATE TABLE IF NOT EXISTS plan_server (
      id TEXT PRIMARY KEY,
      organizationId TEXT NOT NULL,
      planId TEXT NOT NULL,
      serverId TEXT NOT NULL,
      createdAt INTEGER NOT NULL,
      updatedAt INTEGER NOT NULL,
      FOREIGN KEY (organizationId) REFERENCES organization(id) ON DELETE CASCADE,
      FOREIGN KEY (planId) REFERENCES plan(id) ON DELETE CASCADE,
      FOREIGN KEY (serverId) REFERENCES media_server(id) ON DELETE CASCADE
    );
    CREATE UNIQUE INDEX IF NOT EXISTS plan_server_plan_server_uidx
    ON plan_server (planId, serverId);
    CREATE INDEX IF NOT EXISTS plan_server_org_idx ON plan_server (organizationId, planId);

    CREATE TABLE IF NOT EXISTS media_account (
      id TEXT PRIMARY KEY,
      organizationId TEXT NOT NULL,
      serverId TEXT NOT NULL,
      customerId TEXT NOT NULL,
      subscriptionId TEXT,
      provider TEXT NOT NULL CHECK (provider IN ('emby','jellyfin')),
      username TEXT NOT NULL,
      remoteUserId TEXT,
      status TEXT NOT NULL DEFAULT 'provisioning',
      createdAt INTEGER NOT NULL,
      updatedAt INTEGER NOT NULL,
      FOREIGN KEY (organizationId) REFERENCES organization(id) ON DELETE CASCADE,
      FOREIGN KEY (serverId) REFERENCES media_server(id) ON DELETE CASCADE,
      FOREIGN KEY (customerId) REFERENCES customer(id) ON DELETE CASCADE,
      FOREIGN KEY (subscriptionId) REFERENCES subscription(id) ON DELETE SET NULL
    );
    CREATE INDEX IF NOT EXISTS media_account_org_idx ON media_account (organizationId);

    CREATE TABLE IF NOT EXISTS manual_payment (
      id TEXT PRIMARY KEY,
      organizationId TEXT NOT NULL,
      customerId TEXT NOT NULL,
      subscriptionId TEXT,
      amountCents INTEGER NOT NULL,
      currency TEXT NOT NULL,
      method TEXT NOT NULL,
      reference TEXT,
      notes TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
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

    CREATE TABLE IF NOT EXISTS member_quota (
      id TEXT PRIMARY KEY,
      organizationId TEXT NOT NULL,
      memberId TEXT NOT NULL,
      maxCustomers INTEGER,
      createdAt INTEGER NOT NULL,
      updatedAt INTEGER NOT NULL,
      FOREIGN KEY (organizationId) REFERENCES organization(id) ON DELETE CASCADE,
      FOREIGN KEY (memberId) REFERENCES member(id) ON DELETE CASCADE
    );
    CREATE UNIQUE INDEX IF NOT EXISTS member_quota_org_member_uidx
    ON member_quota (organizationId, memberId);

    CREATE TABLE IF NOT EXISTS member_plan_scope (
      id TEXT PRIMARY KEY,
      organizationId TEXT NOT NULL,
      memberId TEXT NOT NULL,
      planId TEXT NOT NULL,
      createdAt INTEGER NOT NULL,
      FOREIGN KEY (organizationId) REFERENCES organization(id) ON DELETE CASCADE,
      FOREIGN KEY (memberId) REFERENCES member(id) ON DELETE CASCADE,
      FOREIGN KEY (planId) REFERENCES plan(id) ON DELETE CASCADE
    );
    CREATE UNIQUE INDEX IF NOT EXISTS member_plan_scope_org_member_plan_uidx
    ON member_plan_scope (organizationId, memberId, planId);

    CREATE TABLE IF NOT EXISTS member_server_scope (
      id TEXT PRIMARY KEY,
      organizationId TEXT NOT NULL,
      memberId TEXT NOT NULL,
      serverId TEXT NOT NULL,
      createdAt INTEGER NOT NULL,
      FOREIGN KEY (organizationId) REFERENCES organization(id) ON DELETE CASCADE,
      FOREIGN KEY (memberId) REFERENCES member(id) ON DELETE CASCADE,
      FOREIGN KEY (serverId) REFERENCES media_server(id) ON DELETE CASCADE
    );
    CREATE UNIQUE INDEX IF NOT EXISTS member_server_scope_org_member_server_uidx
    ON member_server_scope (organizationId, memberId, serverId);

    CREATE TABLE IF NOT EXISTS audit_log (
      id TEXT PRIMARY KEY,
      organizationId TEXT,
      userId TEXT,
      action TEXT NOT NULL,
      resourceType TEXT,
      resourceId TEXT,
      metadataJson TEXT,
      createdAt INTEGER NOT NULL,
      FOREIGN KEY (organizationId) REFERENCES organization(id) ON DELETE SET NULL,
      FOREIGN KEY (userId) REFERENCES user(id) ON DELETE SET NULL
    );
    CREATE INDEX IF NOT EXISTS audit_log_org_created_idx ON audit_log (organizationId, createdAt);
  `);

  ensureColumn("customer", "username", "TEXT");
  ensureColumn("customer", "password", "TEXT");
  ensureColumn("customer", "email", "TEXT");
  ensureColumn("customer", "createdByUserId", "TEXT");
  ensureColumn("customer", "status", "TEXT NOT NULL DEFAULT 'active'");
  ensureColumn("plan", "autoAssignLeastLoaded", "INTEGER NOT NULL DEFAULT 0");

  sqlite.exec(`
    CREATE INDEX IF NOT EXISTS customer_org_creator_idx
    ON customer (organizationId, createdByUserId);

    UPDATE customer
    SET username = COALESCE(username, fullName)
    WHERE username IS NULL OR trim(username) = '';

    CREATE UNIQUE INDEX IF NOT EXISTS customer_org_username_uidx
    ON customer (organizationId, username);
  `);
}
