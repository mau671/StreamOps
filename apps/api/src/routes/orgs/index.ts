import { Hono } from "hono";
import accessRoutes from "./access.js";
import customerRoutes from "./customers.js";
import dashboardRoutes from "./dashboard.js";
import paymentRoutes from "./payments.js";
import planRoutes from "./plans.js";
import settingsRoutes from "./settings.js";
import serverRoutes from "./servers.js";
import subscriptionRoutes from "./subscriptions.js";
import { requireOrgAccess, type Variables } from "./shared.js";

export const orgRoutes = new Hono<{ Variables: Variables }>();

orgRoutes.use("/*", requireOrgAccess);

orgRoutes.route("/dashboard", dashboardRoutes);
orgRoutes.route("/customers", customerRoutes);
orgRoutes.route("/plans", planRoutes);
orgRoutes.route("/servers", serverRoutes);
orgRoutes.route("/subscriptions", subscriptionRoutes);
orgRoutes.route("/access", accessRoutes);
orgRoutes.route("/payments", paymentRoutes);
orgRoutes.route("/settings", settingsRoutes);
