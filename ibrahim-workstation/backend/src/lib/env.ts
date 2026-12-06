import { z } from "zod";

const httpOrigin = z.string().url().refine((value) => {
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  return ["http:", "https:"].includes(url.protocol) && url.origin === value;
}, "A single HTTP(S) frontend origin without a trailing slash is required.");

const serverEnvironment = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  FRONTEND_ORIGIN: httpOrigin.default("http://localhost:3000"),
  SESSION_SECRET: z.string().min(64).max(512),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(1).default(0),
});

export type ServerEnvironment = z.infer<typeof serverEnvironment>;

export function parseServerEnvironment(input: Record<string, unknown>): ServerEnvironment {
  const result = serverEnvironment.safeParse(input);
  if (!result.success) {
    const fields = [...new Set(result.error.issues.map((issue) => issue.path.join(".")))];
    throw new Error(`Invalid server configuration: ${fields.join(", ")}.`);
  }
  return result.data;
}

const postgresUrl = z.string().url().refine(
  (value) => URL.canParse(value) && ["postgres:", "postgresql:"].includes(new URL(value).protocol),
  "A PostgreSQL connection URL is required.",
);

const databaseEnvironment = z.object({ DATABASE_URL: postgresUrl });

// Validate when database work is requested, not while rendering the foundation.
export function getDatabaseEnvironment() {
  const result = databaseEnvironment.safeParse({ DATABASE_URL: process.env.DATABASE_URL });
  if (!result.success) {
    // Do not include environment values or connection details in errors.
    throw new Error("Database configuration is missing or invalid. Configure DATABASE_URL securely on the server.");
  }
  return result.data;
}
