import { serve } from "@hono/node-server";
import { cors } from "hono/cors";
import { Hono } from "hono";
import { auth } from "./auth.js";
import { env } from "./env.js";
import { ensureAppSchema } from "./db-bootstrap.js";
import { orgRoutes } from "./routes/orgs/index.js";

ensureAppSchema();

const app = new Hono();

app.use(
  "*",
  cors({
    origin: env.CORS_ORIGIN,
    allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization"],
    credentials: true,
  }),
);

app.get("/health", (c) => c.json({ ok: true }));

app.on(["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"], "/api/auth/*", async (c) => {
  const handler = (auth as { handler?: (request: Request) => Promise<Response> }).handler;

  if (!handler) {
    return c.json(
      {
        ok: false,
        message: "Better Auth handler no disponible. Revisa la versión/configuración.",
      },
      500,
    );
  }

  return handler(c.req.raw);
});

app.route("/api", orgRoutes);

app.get("/", (c) => c.text("API running"));
serve(
  {
    fetch: app.fetch,
    port: env.PORT,
  },
  (info) => {
    console.log(`API listening on http://localhost:${info.port}`);
  },
);
