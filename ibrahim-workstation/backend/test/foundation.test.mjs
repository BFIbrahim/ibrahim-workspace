import { test } from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../dist/app.js";
import { parseServerEnvironment, getDatabaseEnvironment } from "../dist/lib/env.js";
const TEST_SECRET = "test-only-not-production-".repeat(4);

test("configuration rejects invalid ports and unsafe/non-origin CORS values", () => {
  for (const input of [
    { PORT: "not-a-port" }, { PORT: "0" }, { PORT: "65536" },
    { FRONTEND_ORIGIN: "*" }, { FRONTEND_ORIGIN: "https://example.com/path" },
    { FRONTEND_ORIGIN: "file:///private-value" },
  ]) {
    assert.throws(() => parseServerEnvironment({ SESSION_SECRET: TEST_SECRET, ...input }), /Invalid server configuration:/);
  }
  assert.equal(parseServerEnvironment({SESSION_SECRET: TEST_SECRET}).PORT, 4000);
  assert.throws(()=>parseServerEnvironment({SESSION_SECRET:"short"}));
});

test("invalid database settings return sanitized errors", () => {
  const previous = process.env.DATABASE_URL;
  try {
    process.env.DATABASE_URL = "invalid-private-configuration";
    assert.throws(() => getDatabaseEnvironment(), (error) => {
      assert.match(error.message, /Database configuration is missing or invalid/);
      assert.equal(error.message.includes("invalid-private-configuration"), false);
      return true;
    });
  } finally {
    if (previous === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previous;
  }
});

test("HTTP health, CORS boundary and unknown routes", async () => {
  const originalUrl = process.env.DATABASE_URL;
  const originalMode = process.env.NODE_ENV;
  delete process.env.DATABASE_URL;
  process.env.NODE_ENV = "test";
  const app = await createApp(parseServerEnvironment({ NODE_ENV: "test", SESSION_SECRET: TEST_SECRET }));
  try {
    await app.listen(0, "127.0.0.1");
    const baseUrl = await app.getUrl();
    const response = await fetch(`${baseUrl}/api/health`, { headers: { Origin: "http://localhost:3000" } });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { status: "ok", service: "Ibrahim Workstation API", scope: "application" });
    assert.equal(response.headers.get("access-control-allow-origin"), "http://localhost:3000");
    assert.equal(response.headers.get("x-powered-by"), null);
    const untrusted = await fetch(`${baseUrl}/api/health`, { headers: { Origin: "https://untrusted.example" } });
    assert.notEqual(untrusted.headers.get("access-control-allow-origin"), "https://untrusted.example");
    // A fixed allow-origin still prevents untrusted browsers reading responses.
    assert.notEqual(untrusted.headers.get("access-control-allow-origin"), "https://untrusted.example");
    assert.equal((await fetch(`${baseUrl}/api/missing`)).status, 404);
    const readiness = await fetch(`${baseUrl}/api/health/ready`);
    assert.equal(readiness.status, 503);
    const failure = await readiness.json();
    assert.equal(failure.message, "Service unavailable.");
  } finally {
    await app.close();
    if (originalUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = originalUrl;
    if (originalMode === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalMode;
  }
});
