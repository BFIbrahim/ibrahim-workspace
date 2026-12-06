import { createServer } from "node:http";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";

export function prepareConnection(connection, password, projectRef) {
  if (typeof connection !== "string" || typeof password !== "string" || /[\r\n]/.test(connection)) throw new Error("Use a single connection URL.");
  let url;
  try { url = new URL(connection.trim()); } catch { throw new Error("Paste the Session pooler URI from the project's Connect dialog."); }
  if (!["postgres:", "postgresql:"].includes(url.protocol) ||
      !url.hostname.endsWith(".pooler.supabase.com") || url.port !== "5432" ||
      decodeURIComponent(url.username) !== `postgres.${projectRef}` ||
      url.pathname !== "/postgres" || url.hash) {
    throw new Error("Use this project's Session pooler URI on port 5432, not a different project or transaction pooler.");
  }
  if (password) url.password = password;
  if (!url.password || /YOUR.?PASSWORD/i.test(decodeURIComponent(url.password))) throw new Error("Enter the project's database password in the password field.");
  url.searchParams.set("sslmode", "verify-full");
  return url.toString();
}

export function createSetupServer({ projectRef, envFile, onSaved = () => {} }) {
  if (!/^[a-z]{20}$/.test(projectRef)) throw new Error("A valid project reference is required.");
  const token = randomBytes(32).toString("hex");
  let saved = false;
  const server = createServer(async (request, response) => {
    const address = server.address();
    const host = `127.0.0.1:${address.port}`;
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("X-Frame-Options", "DENY");
    response.setHeader("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
    response.setHeader("Referrer-Policy", "no-referrer");
    const send = (status, message) => { response.writeHead(status, { "Content-Type": "text/plain; charset=utf-8" }); response.end(message); };
    if (request.headers.host !== host || request.url !== "/") return send(403,"Local access only.");
    if (request.method === "GET") {
      response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      return response.end(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Ibrahim Workstation — Secure database setup</title><style>body{font:16px/1.6 system-ui;background:#f3f6fa;color:#183047;margin:0;padding:32px}main{max-width:660px;margin:30px auto;background:white;padding:32px;border-radius:16px}label{display:block;margin-top:20px;font-weight:600}input{box-sizing:border-box;width:100%;padding:12px;margin-top:8px;border:1px solid #9aabbc;border-radius:6px}button{background:#08766b;color:white;padding:12px 18px;border:0;border-radius:6px;margin-top:24px;font:inherit}small{color:#53677c}</style><main><h1>Secure database setup</h1><p>Ibrahim Workstation • Development PostgreSQL</p><p>This temporary form runs only on your computer. It saves the connection to the ignored backend environment file. Nothing is sent to the chat.</p><ol><li>Open your Supabase project and select <strong>Connect</strong>.</li><li>Select <strong>Session pooler</strong> and copy the connection URI (port <strong>5432</strong>). You can leave its password placeholder unchanged.</li><li>Paste the URI below and enter the database password separately.</li></ol><p><small>Project reference: ${projectRef}. This form does not reset passwords or overwrite an existing environment file.</small></p><form method="post" action="/"><input type="hidden" name="csrf" value="${token}"><label>Session pooler connection URI<input name="connection" type="password" autocomplete="off" required></label><label>Database password<input name="password" type="password" autocomplete="off"></label><button type="submit">Save locally</button></form></main></html>`);
    }
    if (request.method !== "POST" || request.headers.origin !== `http://${host}` || saved ||
        !request.headers["content-type"]?.startsWith("application/x-www-form-urlencoded")) return send(403,"Request rejected.");
    try {
      let body = "";
      for await (const chunk of request) {
        body += chunk.toString();
        if (Buffer.byteLength(body) > 8192) return send(413,"Form is too large.");
      }
      const data = new URLSearchParams(body);
      const received = Buffer.from(data.get("csrf") ?? "");
      const expected = Buffer.from(token);
      if (received.length !== expected.length || !timingSafeEqual(received, expected)) return send(403,"Request rejected.");
      const url = prepareConnection(data.get("connection"), data.get("password") ?? "", projectRef);
      saved = true;
      try {
        // Session mode is suitable for this initial small app and migrations.
        // wx refuses to overwrite any existing secrets/configuration.
        await writeFile(envFile, `NODE_ENV=development\nPORT=4000\nFRONTEND_ORIGIN=http://localhost:3000\nDATABASE_URL="${url}"\nDIRECT_URL="${url}"\n`, { flag:"wx", mode:0o600 });
      } catch {
        return send(409,"Configuration could not be saved. An existing file will never be overwritten. Ask the assistant to inspect file status without printing secrets.");
      }
      send(200,"Saved locally. Return to the chat and say: Database details saved. No credentials were sent to the chat.");
      onSaved();
      server.close();
    } catch {
      // Never reflect form values, passwords, URLs or exception details.
      return send(400,"Invalid form. Go back and use this project's Session pooler URI on port 5432 and its database password.");
    }
  });
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const projectRef = process.argv[2];
  const server = createSetupServer({ projectRef, envFile:fileURLToPath(new URL("../.env", import.meta.url)), onSaved:()=>console.log("Database details saved locally. No secrets printed.") });
  server.listen(0,"127.0.0.1",()=>console.log(`Secure local setup: http://127.0.0.1:${server.address().port}`));
  setTimeout(()=>server.close(),20*60*1000).unref();
}
