import { createAccessControl } from "better-auth/plugins/access";
import {
  adminAc,
  defaultStatements,
  memberAc,
  ownerAc,
} from "better-auth/plugins/organization/access";

const statement = {
  ...defaultStatements,
  customers: ["read", "read_own", "create", "update", "update_own", "delete", "delete_own"],
  plans: ["read", "create", "update", "delete"],
  servers: ["read", "create", "update", "delete"],
  subscriptions: ["read", "read_own", "create", "update", "delete"],
  access: ["read", "read_own", "create", "migrate"],
  payments: ["read", "read_own", "create", "confirm"],
  settings: ["read", "update"],
  reseller: ["manage"],
} as const;

export const ac = createAccessControl(statement);

export const owner = ac.newRole({
  ...ownerAc.statements,
  customers: ["read", "create", "update", "delete"],
  plans: ["read", "create", "update", "delete"],
  servers: ["read", "create", "update", "delete"],
  subscriptions: ["read", "create", "update", "delete"],
  access: ["read", "create", "migrate"],
  payments: ["read", "create", "confirm"],
  settings: ["read", "update"],
  reseller: ["manage"],
});

export const admin = ac.newRole({
  ...adminAc.statements,
  customers: ["read", "create", "update", "delete"],
  plans: ["read", "create", "update", "delete"],
  servers: ["read", "create", "update", "delete"],
  subscriptions: ["read", "create", "update", "delete"],
  access: ["read", "create", "migrate"],
  payments: ["read", "create", "confirm"],
  settings: ["read", "update"],
  reseller: ["manage"],
});

export const member = ac.newRole({
  ...memberAc.statements,
  customers: ["read"],
  plans: ["read"],
  servers: ["read"],
  subscriptions: ["read"],
  access: ["read"],
  payments: ["read"],
  settings: ["read"],
});

export const reseller = ac.newRole({
  customers: ["read_own", "create", "update_own", "delete_own"],
  plans: ["read"],
  servers: ["read"],
  subscriptions: ["read_own"],
  access: ["read_own", "create", "migrate"],
  payments: ["read_own"],
  settings: ["read"],
});
