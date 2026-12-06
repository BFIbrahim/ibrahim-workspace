import { config } from "dotenv";
import { fileURLToPath } from "node:url";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../dist/generated/prisma/client.js";
import { bootstrapFirstAdmin } from "../dist/auth/admin-bootstrap.js";

config({path:fileURLToPath(new URL("../.env",import.meta.url)),quiet:true});
// Local-only credential file, ignored by .gitignore; never read from chat.
const credentials=config({path:fileURLToPath(new URL("../.env.admin",import.meta.url)),quiet:true}).parsed;
let client;
try {
  if(!process.env.DATABASE_URL||!credentials) throw new Error();
  client=new PrismaClient({adapter:new PrismaPg({connectionString:process.env.DATABASE_URL,connectionTimeoutMillis:10000}),log:[]});
  await bootstrapFirstAdmin(client,{name:credentials.ADMIN_NAME,email:credentials.ADMIN_EMAIL,password:credentials.ADMIN_PASSWORD});
  console.log("First administrator created. No credentials displayed. Remove the local .env.admin credential file after verifying login.");
} catch {
  console.error("Administrator setup did not complete. Verify local credentials, password policy, database access, and that no account exists. No sensitive details displayed.");
  process.exitCode=1;
} finally {if(client)await client.$disconnect();}
