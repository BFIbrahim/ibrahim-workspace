import { config } from "dotenv";
import { fileURLToPath } from "node:url";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../dist/generated/prisma/client.js";
import { resetAdminPassword } from "../dist/auth/admin-password-reset.js";

config({ path: fileURLToPath(new URL("../.env", import.meta.url)), quiet: true });

if (!process.argv.includes("--confirm-admin-password-reset")) {
  console.error("Refusing to reset an administrator password without explicit confirmation.");
  process.exitCode = 1;
} else {
  const credentials = config({
    path: fileURLToPath(new URL("../.env.admin-reset", import.meta.url)),
    quiet: true,
  }).parsed;
  let client;
  try {
    if (!process.env.DATABASE_URL || !credentials) throw new Error();
    client = new PrismaClient({
      adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 10000 }),
      log: [],
    });
    const result = await resetAdminPassword(client, {
      email: credentials.ADMIN_EMAIL,
      password: credentials.ADMIN_PASSWORD,
    });
    console.log(`Administrator password updated. Revoked ${result.sessionsRevoked} session(s). No credentials displayed.`);
    console.log("Remove the local .env.admin-reset credential file after verifying sign-in.");
  } catch {
    console.error("Password reset did not complete. Verify local values, database access, and the active administrator account. No sensitive details displayed.");
    process.exitCode = 1;
  } finally {
    if (client) await client.$disconnect();
  }
}
