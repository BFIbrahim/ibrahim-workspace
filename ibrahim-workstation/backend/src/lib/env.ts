import { z } from "zod";

const httpOrigin = z.string().url().refine((value) => {
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  return ["http:", "https:"].includes(url.protocol) && url.origin === value;
}, "A single HTTP(S) frontend origin without a trailing slash is required.");

export function isDiscordWebhookUrl(value: string) {
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  return url.protocol === "https:" &&
    ["discord.com", "discordapp.com"].includes(url.hostname) &&
    (!url.port || url.port === "443") &&
    !url.username &&
    !url.password &&
    !url.search &&
    !url.hash &&
    /^\/api\/webhooks\/\d+\/[A-Za-z0-9._-]+$/.test(url.pathname);
}

export function discordWebhookEnvironmentKey(userId: string) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId)) {
    throw new Error("A valid application user ID is required.");
  }
  return `DISCORD_WEBHOOK_URL_${userId.replaceAll("-", "").toUpperCase()}`;
}

export function getDiscordWebhookUrl(userId: string) {
  const value = process.env[discordWebhookEnvironmentKey(userId)]?.trim();
  return value && isDiscordWebhookUrl(value) ? value : undefined;
}

const discordWebhookKeyPattern = /^DISCORD_WEBHOOK_URL_[A-F0-9]{32}$/;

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
  const invalidWebhookKeys = Object.entries(input)
    .filter(([key]) => key.startsWith("DISCORD_WEBHOOK_URL_"))
    .filter(([key, value]) => {
      if (!discordWebhookKeyPattern.test(key)) return true;
      if (typeof value !== "string" || !value.trim()) return false;
      return !isDiscordWebhookUrl(value.trim());
    })
    .map(([key]) => key);
  if (!result.success || invalidWebhookKeys.length > 0) {
    const fields = [...new Set([
      ...(result.success ? [] : result.error.issues.map(issue => issue.path.join("."))),
      ...invalidWebhookKeys,
    ])];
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
