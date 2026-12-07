import { test } from "node:test";
import assert from "node:assert/strict";
import { DiscordUpdatesRepository } from "../dist/repositories/discord-updates.repository.js";
import { DiscordUpdatesService } from "../dist/discord-updates/discord-updates.service.js";
import { DiscordWebhookClient } from "../dist/discord-updates/discord-webhook.client.js";
import {
  discordWebhookEnvironmentKey,
  getDiscordWebhookUrl,
  isDiscordWebhookUrl,
  parseServerEnvironment,
} from "../dist/lib/env.js";
import {
  discordSendSchema,
  discordUpdatesQuerySchema,
} from "../dist/validators/discord-updates.schemas.js";

const user = {
  id: "3d2c7720-f744-45ac-b8df-3975a63f5c2e",
  name: "Member One",
  email: "member@example.test",
  role: "MEMBER",
};
const workDate = new Date("2026-12-07T00:00:00.000Z");
const webhookUrl = "https://discord.com/api/webhooks/123456789012345678/test-token";
const webhookKey = discordWebhookEnvironmentKey(user.id);

function makeLog(overrides = {}) {
  return {
    id: "5fd7c2d5-6d3e-4e15-8c8d-43e7333a1100",
    workDate,
    status: "OPEN",
    user: { name: user.name },
    projects: [{ project: { name: "Website migration" } }],
    tasks: [
      { title: "Update navigation", status: "IN_PROGRESS" },
      { title: "Review deployment", status: "NOT_STARTED" },
      { title: "Close completed work", status: "COMPLETED" },
    ],
    workPlan: "Complete the mobile navigation changes.",
    developerUpdates: null,
    tomorrowPlan: null,
    discordUpdates: [],
    ...overrides,
  };
}

test("Discord webhook configuration allows only fixed HTTPS Discord webhook endpoints", () => {
  assert.equal(isDiscordWebhookUrl(webhookUrl), true);
  assert.equal(isDiscordWebhookUrl("https://example.com/api/webhooks/123/token"), false);
  assert.equal(isDiscordWebhookUrl("http://discord.com/api/webhooks/123/token"), false);
  assert.equal(isDiscordWebhookUrl("https://discord.com:8443/api/webhooks/123/token"), false);
  assert.equal(isDiscordWebhookUrl("https://discord.com.evil.example/api/webhooks/123/token"), false);
  assert.equal(isDiscordWebhookUrl("https://user:pass@discord.com/api/webhooks/123/token"), false);
  assert.equal(isDiscordWebhookUrl(`${webhookUrl}?redirect=https://example.com`), false);
  assert.throws(() => parseServerEnvironment({
    SESSION_SECRET: "x".repeat(64),
    [webhookKey]: "https://example.com/api/webhooks/123/token",
  }), /DISCORD_WEBHOOK_URL/);
  assert.doesNotThrow(() => parseServerEnvironment({
    SESSION_SECRET: "x".repeat(64),
    [webhookKey]: ` ${webhookUrl} `,
  }));
  assert.equal(discordWebhookEnvironmentKey(user.id), webhookKey);
});

test("Discord update input validates calendar dates, kind, strict fields, and the message limit", () => {
  const parsed = discordSendSchema.parse({
    date: "2026-12-07",
    kind: "START_OF_DAY",
    content: "  Reviewed preview  ",
  });
  assert.equal(parsed.date.toISOString(), workDate.toISOString());
  assert.equal(parsed.content, "Reviewed preview");
  assert.equal(discordUpdatesQuerySchema.safeParse({ date: "2026-02-31" }).success, false);
  assert.equal(discordSendSchema.safeParse({
    date: "2026-12-07",
    kind: "OTHER",
    content: "Message",
  }).success, false);
  assert.equal(discordSendSchema.safeParse({
    date: "2026-12-07",
    kind: "START_OF_DAY",
    content: "x".repeat(2001),
  }).success, false);
});

test("preview reads only the authenticated user's log, makes no delivery record, and omits private client notes", async () => {
  let queriedUserId;
  let claimCount = 0;
  const repository = {
    findDay: async userId => {
      queriedUserId = userId;
      return makeLog({
        importantNotes: "Private internal note",
        pendingClientMessages: "Private client details",
        clientCommunicationSummary: "Private communication details",
      });
    },
    claimAttempt: async () => { claimCount += 1; },
  };
  const webhook = { isConfiguredFor: () => false, deliver: async () => { throw new Error("Preview must not deliver."); } };
  const service = new DiscordUpdatesService(repository, webhook, { workspaceTimeZone: async () => "Asia/Dhaka" });
  const preview = await service.getDay(user, workDate);

  assert.equal(queriedUserId, user.id);
  assert.equal(claimCount, 0);
  assert.equal(preview.webhookConfigured, false);
  assert.equal(preview.webhookConfigKey, webhookKey);
  assert.match(preview.previews.START_OF_DAY, /Daily Work Plan start:/);
  assert.match(preview.previews.START_OF_DAY, /Date: 07 December, 2026/);
  assert.match(preview.previews.START_OF_DAY, /Assigned Projects: Website migration/);
  assert.match(preview.previews.START_OF_DAY, /Today's TODOs:\n- \[In progress\] Update navigation/);
  assert.match(preview.previews.END_OF_DAY, /Completed TODOs:\n- Close completed work/);
  assert.match(preview.previews.END_OF_DAY, /Open TODOs:\n- \[In progress\] Update navigation/);
  assert.match(preview.previews.END_OF_DAY, /Update navigation/);
  assert.doesNotMatch(preview.previews.START_OF_DAY, /Complete the mobile navigation changes|Private internal note|Private client details/);
  assert.doesNotMatch(preview.previews.END_OF_DAY, /Private communication details/);
});

test("delivery uses the configured webhook, disables mention parsing, and never follows redirects", async () => {
  const previousUrl = process.env[webhookKey];
  const previousFetch = globalThis.fetch;
  process.env[webhookKey] = webhookUrl;
  let request;
  globalThis.fetch = async (url, options) => {
    request = { url, options };
    return new Response(null, { status: 204 });
  };
  try {
    const client = new DiscordWebhookClient();
    assert.equal(client.isConfiguredFor(user.id), true);
    assert.equal(client.isConfiguredFor("b2e7564a-0b41-497f-96d2-af6f8291351c"), false);
    assert.equal(getDiscordWebhookUrl(user.id), webhookUrl);
    const result = await client.deliver(user.id, "@everyone reviewed update");
    assert.deepEqual(result, { delivered: true, httpStatus: 204 });
    assert.equal(request.url, webhookUrl);
    assert.equal(request.options.redirect, "error");
    assert.deepEqual(JSON.parse(request.options.body), {
      content: "@everyone reviewed update",
      allowed_mentions: { parse: [] },
    });
  } finally {
    globalThis.fetch = previousFetch;
    if (previousUrl === undefined) delete process.env[webhookKey];
    else process.env[webhookKey] = previousUrl;
  }
});

test("a transport failure is reported as uncertain without leaking provider details", async () => {
  const previousUrl = process.env[webhookKey];
  const previousFetch = globalThis.fetch;
  process.env[webhookKey] = webhookUrl;
  globalThis.fetch = async () => { throw new Error(webhookUrl); };
  try {
    const result = await new DiscordWebhookClient().deliver(user.id, "Preview text");
    assert.equal(result.delivered, false);
    assert.equal(result.uncertain, true);
    assert.equal(result.errorCode, "DELIVERY_OUTCOME_UNCERTAIN");
    assert.doesNotMatch(result.errorMessage, /test-token|webhooks/);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousUrl === undefined) delete process.env[webhookKey];
    else process.env[webhookKey] = previousUrl;
  }
});

test("send persists the exact confirmed text and reports provider failure as uncertain", async () => {
  const claimed = [];
  const completed = [];
  const repository = {
    claimAttempt: async (...args) => {
      claimed.push(args);
      return { updateId: "b4373d46-789a-4f4f-9654-9815771c695c", attemptId: "ca6260a8-627c-4c40-959d-1cd148caa0a2" };
    },
    completeAttempt: async (...args) => {
      completed.push(args);
      return { id: "b4373d46-789a-4f4f-9654-9815771c695c", status: "FAILED" };
    },
  };
  const webhook = {
    isConfiguredFor: userId => userId === user.id,
    deliver: async userId => {
      assert.equal(userId, user.id);
      return ({
      delivered: false,
      httpStatus: null,
      errorCode: "DELIVERY_OUTCOME_UNCERTAIN",
      errorMessage: "Discord did not confirm delivery.",
      uncertain: true,
      });
    },
  };
  const result = await new DiscordUpdatesService(repository, webhook, { workspaceTimeZone: async () => "Asia/Dhaka" }).send(
    user,
    workDate,
    "START_OF_DAY",
    "The reviewed message.",
  );
  assert.deepEqual(claimed, [[user.id, workDate, "START_OF_DAY", "The reviewed message."]]);
  assert.equal(completed[0][0], "ca6260a8-627c-4c40-959d-1cd148caa0a2");
  assert.equal(completed[0][1].uncertain, true);
  assert.equal(result.delivered, false);
  assert.equal(result.uncertain, true);
  assert.equal(result.status, "FAILED");
});

test("send refuses missing webhook configuration before creating a delivery attempt", async () => {
  let claims = 0;
  const repository = {
    claimAttempt: async () => { claims += 1; },
  };
  const webhook = { isConfiguredFor: () => false, deliver: async () => { throw new Error("Must not deliver."); } };
  await assert.rejects(
    new DiscordUpdatesService(repository, webhook, { workspaceTimeZone: async () => "Asia/Dhaka" }).send(user, workDate, "START_OF_DAY", "Message"),
    /webhook in the backend environment/i,
  );
  assert.equal(claims, 0);
});

test("attempt claim locks and scopes the daily log before inserting an exact content snapshot", async () => {
  const operations = [];
  let createUpdate;
  let createAttempt;
  const transaction = {
    $queryRaw: async () => { operations.push("lock-log"); return []; },
    dailyWorkLog: {
      findFirst: async ({ where }) => {
        operations.push("find-log");
        assert.deepEqual(where, { userId: user.id, workDate, archivedAt: null });
        return { id: makeLog().id, status: "OPEN" };
      },
    },
    discordUpdate: {
      findUnique: async () => { operations.push("find-update"); return null; },
      create: async ({ data }) => {
        createUpdate = data;
        return { id: "b4373d46-789a-4f4f-9654-9815771c695c" };
      },
    },
    discordDeliveryAttempt: {
      create: async ({ data }) => {
        createAttempt = data;
        return { id: "ca6260a8-627c-4c40-959d-1cd148caa0a2" };
      },
    },
  };
  const repository = new DiscordUpdatesRepository({
    client: { $transaction: callback => callback(transaction) },
  });
  const result = await repository.claimAttempt(user.id, workDate, "START_OF_DAY", "Exact approved content");

  assert.deepEqual(operations, ["lock-log", "find-log", "find-update"]);
  assert.equal(createUpdate.requestedById, user.id);
  assert.equal(createUpdate.content, "Exact approved content");
  assert.equal(createAttempt.content, createUpdate.content);
  assert.equal(createAttempt.attemptNumber, 1);
  assert.deepEqual(result, {
    updateId: "b4373d46-789a-4f4f-9654-9815771c695c",
    attemptId: "ca6260a8-627c-4c40-959d-1cd148caa0a2",
  });
});

test("completion stores confirmed success and known failures without retaining provider bodies", async () => {
  const updates = [];
  const attempts = [];
  const transaction = {
    discordDeliveryAttempt: {
      findUnique: async () => ({
        id: "ca6260a8-627c-4c40-959d-1cd148caa0a2",
        discordUpdateId: "b4373d46-789a-4f4f-9654-9815771c695c",
        status: "PENDING",
      }),
      update: async ({ data }) => { attempts.push(data); },
    },
    discordUpdate: {
      update: async ({ data }) => {
        updates.push(data);
        return { id: "b4373d46-789a-4f4f-9654-9815771c695c", status: data.status };
      },
    },
  };
  const repository = new DiscordUpdatesRepository({
    client: { $transaction: callback => callback(transaction) },
  });
  await repository.completeAttempt("ca6260a8-627c-4c40-959d-1cd148caa0a2", { httpStatus: 204 });
  assert.equal(attempts[0].status, "SENT");
  assert.equal(attempts[0].httpStatus, 204);
  assert.equal(updates[0].status, "SENT");
  assert.equal(updates[0].uncertainDelivery, false);

  await repository.completeAttempt("ca6260a8-627c-4c40-959d-1cd148caa0a2", {
    httpStatus: 400,
    errorCode: "DISCORD_HTTP_ERROR",
    errorMessage: "Discord rejected the update.",
    uncertain: false,
  });
  assert.equal(attempts[1].status, "FAILED");
  assert.equal(attempts[1].httpStatus, 400);
  assert.equal(attempts[1].errorMessage, "Discord rejected the update.");
  assert.equal(updates[1].status, "FAILED");
  assert.equal(updates[1].uncertainDelivery, false);
});

test("uncertain delivery cannot be retried until the owner reconciles its outcome", async () => {
  const transaction = {
    $queryRaw: async () => [],
    dailyWorkLog: {
      findFirst: async () => ({ id: makeLog().id, status: "OPEN" }),
    },
    discordUpdate: {
      findUnique: async () => ({
        id: "b4373d46-789a-4f4f-9654-9815771c695c",
        status: "FAILED",
        uncertainDelivery: true,
        attempts: [{ attemptNumber: 1 }],
      }),
    },
    discordDeliveryAttempt: {
      create: async () => { throw new Error("An uncertain update cannot add an attempt."); },
    },
  };
  const repository = new DiscordUpdatesRepository({
    client: { $transaction: callback => callback(transaction) },
  });
  await assert.rejects(
    repository.claimAttempt(user.id, workDate, "START_OF_DAY", "Retry"),
    /reconcile the uncertain delivery/i,
  );
});

test("reconciliation records a verified non-delivery and permits an explicit retry", async () => {
  let logicalUpdate;
  let failedAttempt;
  let addedAttempt;
  const existingUpdate = {
    id: "b4373d46-789a-4f4f-9654-9815771c695c",
    status: "FAILED",
    uncertainDelivery: true,
    attempts: [{
      id: "ca6260a8-627c-4c40-959d-1cd148caa0a2",
      attemptNumber: 1,
      status: "FAILED",
      startedAt: new Date(Date.now() - 60_000),
    }],
  };
  const transaction = {
    $queryRaw: async () => [],
    discordUpdate: {
      findFirst: async ({ where }) => {
        assert.deepEqual(where, { id: existingUpdate.id, requestedById: user.id });
        return existingUpdate;
      },
      update: async ({ data }) => {
        logicalUpdate = data;
        Object.assign(existingUpdate, data);
        return { id: existingUpdate.id };
      },
      findUnique: async () => existingUpdate,
    },
    discordDeliveryAttempt: {
      update: async ({ data }) => { failedAttempt = data; },
      create: async ({ data }) => {
        addedAttempt = data;
        return { id: "7b0b4f7f-8aa1-4f29-9725-e0f1ccac8dc0" };
      },
    },
    dailyWorkLog: {
      findFirst: async () => ({ id: makeLog().id, status: "OPEN" }),
    },
  };
  const repository = new DiscordUpdatesRepository({
    client: { $transaction: callback => callback(transaction) },
  });
  await repository.reconcile(user.id, existingUpdate.id, "VERIFIED_NOT_DELIVERED");
  assert.equal(logicalUpdate.status, "FAILED");
  assert.equal(logicalUpdate.uncertainDelivery, false);
  assert.equal(logicalUpdate.errorCode, "MANUALLY_CONFIRMED_NOT_DELIVERED");

  await repository.claimAttempt(user.id, workDate, "START_OF_DAY", "Edited and confirmed retry");
  assert.equal(failedAttempt, undefined);
  assert.equal(addedAttempt.attemptNumber, 2);
  assert.equal(addedAttempt.content, "Edited and confirmed retry");
  assert.equal(existingUpdate.status, "PENDING");
});

test("reconciliation can mark an uncertain attempt delivered without inventing an HTTP response", async () => {
  const update = {
    id: "b4373d46-789a-4f4f-9654-9815771c695c",
    status: "FAILED",
    uncertainDelivery: true,
    attempts: [{
      id: "ca6260a8-627c-4c40-959d-1cd148caa0a2",
      status: "FAILED",
      startedAt: new Date(Date.now() - 60_000),
    }],
  };
  let reconciliation;
  const transaction = {
    $queryRaw: async () => [],
    discordUpdate: {
      findFirst: async () => update,
      update: async ({ data }) => { reconciliation = data; },
    },
    discordDeliveryAttempt: {
      update: async () => { throw new Error("A completed failed attempt must remain an accurate snapshot."); },
    },
  };
  const repository = new DiscordUpdatesRepository({
    client: { $transaction: callback => callback(transaction) },
  });
  await repository.reconcile(user.id, update.id, "VERIFIED_DELIVERED");
  assert.equal(reconciliation.status, "SENT");
  assert.ok(reconciliation.sentAt instanceof Date);
  assert.equal(reconciliation.uncertainDelivery, false);
  assert.equal(reconciliation.errorCode, "MANUALLY_CONFIRMED_DELIVERED");
});
