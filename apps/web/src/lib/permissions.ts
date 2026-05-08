import { createAccessControl } from "better-auth/plugins/access";
import { defaultStatements } from "better-auth/plugins/organization/access";

const statement = {
  ...defaultStatements,
  customers: [
    "read",
    "read_own",
    "create",
    "update",
    "update_own",
    "delete",
    "delete_own",
  ],
  plans: ["read", "create", "update", "delete"],
  servers: ["read", "create", "update", "delete"],
  subscriptions: ["read", "read_own", "create", "update", "delete"],
  access: ["read", "read_own", "create", "migrate"],
  payments: ["read", "read_own", "create", "confirm"],
  settings: ["read", "update"],
  reseller: ["manage"],
} as const;

export const ac = createAccessControl(statement);
