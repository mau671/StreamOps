import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  PORT: z.coerce.number().default(8787),
  CORS_ORIGIN: z.url().default("http://localhost:5173"),
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.url().default("http://localhost:8787"),
  DATABASE_URL: z.string().default("./data/app.db"),
  APP_ENCRYPTION_KEY: z.string().min(32).default("dev-encryption-key-change-me-32chars"),
});

export const env = envSchema.parse(process.env);
