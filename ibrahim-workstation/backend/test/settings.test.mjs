import { test } from "node:test";
import assert from "node:assert/strict";
import { SettingsService } from "../dist/settings/settings.service.js";
import {
  accountUpdateSchema,
  changePasswordSchema,
  profileUpdateSchema,
  workspaceSettingsSchema,
} from "../dist/settings/settings.schemas.js";
import { getWorkspaceWorkDate } from "../dist/lib/workspace-date.js";
import { getReportMonthRange } from "../dist/reports/reports.service.js";
import { createHash } from "node:crypto";
import { hashPassword, verifyPassword } from "../dist/auth/password.js";

function makeServiceHarness(initialUsers, initialSessions = []) {
  const users = new Map(initialUsers.map(user => [user.id, { archivedAt: null, isActive: true, ...user }]));
  const sessions = new Map(initialSessions.map(session => [session.tokenHash, session]));
  const transaction = {
    $executeRaw: async () => {},
    user: {
      findUnique: async ({ where }) => users.get(where.id) ?? null,
      findFirst: async ({ where }) => {
        const user = users.get(where.id);
        return user && user.archivedAt === null ? { id: user.id, role: user.role, isActive: user.isActive } : null;
      },
      count: async ({ where }) => [...users.values()].filter(user =>
        user.role === where.role && user.isActive === where.isActive && user.archivedAt === null).length,
      update: async ({ where, data }) => {
        const user = users.get(where.id);
        Object.assign(user, data, { updatedAt: new Date() });
        return { ...user };
      },
      updateMany: async ({ where, data }) => {
        const user = users.get(where.id);
        if (!user || user.archivedAt !== null) return { count: 0 };
        Object.assign(user, data, { updatedAt: new Date() });
        return { count: 1 };
      },
    },
    authSession: {
      deleteMany: async ({ where }) => {
        let count = 0;
        for (const [hash, session] of sessions) {
          const matchesUser = where.userId === undefined || session.userId === where.userId;
          const excludedHash = where.tokenHash?.not;
          if (matchesUser && (!excludedHash || hash !== excludedHash)) {
            sessions.delete(hash);
            count += 1;
          }
        }
        return { count };
      },
    },
  };
  const prisma = {
    client: {
      ...transaction,
      $transaction: callback => callback(transaction),
    },
  };
  return { service: new SettingsService(prisma, { limit: async () => {} }), users, sessions };
}

test("settings schemas normalize profiles, require strong passwords, and validate IANA timezones", () => {
  assert.deepEqual(profileUpdateSchema.parse({ email: "  OWNER@EXAMPLE.TEST " }), { email: "owner@example.test" });
  assert.equal(profileUpdateSchema.safeParse({}).success, false);
  assert.equal(changePasswordSchema.safeParse({ currentPassword: "old", newPassword: "short" }).success, false);
  assert.equal(workspaceSettingsSchema.safeParse({ timeZone: "Mars/Olympus" }).success, false);
  assert.equal(workspaceSettingsSchema.safeParse({ timeZone: "America/New_York" }).success, true);
  assert.equal(accountUpdateSchema.safeParse({ role: "ROOT" }).success, false);
});

test("workspace timezone controls work dates and report month UTC boundaries", () => {
  assert.equal(
    getWorkspaceWorkDate(new Date("2026-12-07T04:30:00.000Z"), "America/New_York").toISOString(),
    "2026-12-06T00:00:00.000Z",
  );
  const range = getReportMonthRange("2026-12", "America/New_York");
  assert.equal(range.instantStart.toISOString(), "2026-12-01T05:00:00.000Z");
  assert.equal(range.instantEnd.toISOString(), "2027-01-01T05:00:00.000Z");
  const dstRange = getReportMonthRange("2026-03", "America/New_York");
  assert.equal(dstRange.instantStart.toISOString(), "2026-03-01T05:00:00.000Z");
  assert.equal(dstRange.instantEnd.toISOString(), "2026-04-01T04:00:00.000Z");
});

test("account settings protect the last active administrator and permit unchanged self-role fields", async () => {
  const admin = { id: "admin-id", name: "Owner", email: "owner@example.test", role: "ADMIN" };
  const manager = { id: "manager-id", name: "Manager", email: "manager@example.test", role: "MANAGER" };
  const oneAdmin = makeServiceHarness([admin, manager]);
  await assert.rejects(
    oneAdmin.service.updateAccount(manager, admin.id, { role: "MEMBER" }),
    /last active administrator/i,
  );
  assert.equal(oneAdmin.users.get(admin.id).role, "ADMIN");

  const multipleAdmins = makeServiceHarness([admin, { ...manager, role: "ADMIN" }]);
  const updated = await multipleAdmins.service.updateAccount(admin, admin.id, {
    name: "Updated owner",
    role: "ADMIN",
    isActive: true,
  });
  assert.equal(updated.name, "Updated owner");
  await assert.rejects(
    multipleAdmins.service.updateAccount(admin, admin.id, { isActive: false }),
    /own role or deactivate/i,
  );
});

test("administrative password reset hashes the replacement and revokes target sessions", async () => {
  const target = {
    id: "member-id",
    name: "Member",
    email: "member@example.test",
    role: "MEMBER",
    passwordHash: "old-hash",
  };
  const actor = { id: "admin-id", name: "Admin", email: "admin@example.test", role: "ADMIN" };
  const harness = makeServiceHarness(
    [target],
    [
      { tokenHash: "target-session", userId: target.id },
      { tokenHash: "admin-session", userId: actor.id },
    ],
  );
  await assert.rejects(harness.service.resetAccountPassword(actor.id, actor.id, "A new safe password 123!"), /own account/i);
  const result = await harness.service.resetAccountPassword(actor.id, target.id, "A new safe password 123!");
  assert.deepEqual(result, { updated: true });
  assert.notEqual(harness.users.get(target.id).passwordHash, "A new safe password 123!");
  assert.equal(await verifyPassword("A new safe password 123!", harness.users.get(target.id).passwordHash), true);
  assert.equal(harness.sessions.has("target-session"), false);
  assert.equal(harness.sessions.has("admin-session"), true);
});

test("self-service password change verifies the current secret and preserves only this session", async () => {
  const currentPassword = "Existing strong passphrase 123!";
  const nextPassword = "Replacement strong passphrase 456!";
  const sessionId = "current-session-id";
  const currentHash = createHash("sha256").update(sessionId).digest("hex");
  const member = {
    id: "member-id",
    name: "Member",
    email: "member@example.test",
    role: "MEMBER",
    passwordHash: await hashPassword(currentPassword),
  };
  const harness = makeServiceHarness(
    [member],
    [
      { tokenHash: currentHash, userId: member.id },
      { tokenHash: "other-session", userId: member.id },
    ],
  );
  await assert.rejects(harness.service.changePassword(member.id, sessionId, "incorrect", nextPassword), /current password is incorrect/i);
  await harness.service.changePassword(member.id, sessionId, currentPassword, nextPassword);
  assert.equal(await verifyPassword(currentPassword, harness.users.get(member.id).passwordHash), false);
  assert.equal(await verifyPassword(nextPassword, harness.users.get(member.id).passwordHash), true);
  assert.equal(harness.sessions.has(currentHash), true);
  assert.equal(harness.sessions.has("other-session"), false);
});
