import "reflect-metadata";
import { Logger } from "@nestjs/common";
import { config } from "dotenv";
import { fileURLToPath } from "node:url";
import { createApp } from "./app.js";
import { parseServerEnvironment } from "./lib/env.js";

async function bootstrap() {
  // dist/main.js and src/main.ts are both one directory below backend/.
  config({ path: fileURLToPath(new URL("../.env", import.meta.url)), quiet: true });
  const environment = parseServerEnvironment(process.env);
  const app = await createApp(environment);
  await app.listen(environment.PORT);
  Logger.log(`Ibrahim Workstation API listening on port ${environment.PORT}`, "Bootstrap");
}

bootstrap().catch(() => {
  // Avoid leaking environment values or connection details in startup logs.
  Logger.error("API startup failed. Check server configuration and port availability.", "Bootstrap");
  process.exitCode = 1;
});
