import { test } from "node:test";
import assert from "node:assert/strict";
import { resetAdminPassword } from "../dist/auth/admin-password-reset.js";
import { verifyPassword } from "../dist/auth/password.js";

const replacementPassword = "A new local-only test passphrase 482!";

test("admin password reset hashes the replacement and revokes authenticated sessions atomically", async () => {
  const previousHash = "existing-hash";
  const events = [];
  let storedHash = previousHash;
  const transaction = {
    $executeRaw: async () => { events.push("locked"); },
    user: {
      findUnique: async ({ where }) => where.email === "admin@example.test"
        ? { id: "admin-id", role: "ADMIN", isActive: true, archivedAt: null }
        : null,
      updateMany: async ({ where, data }) => {
        assert.deepEqual(where, { id: "admin-id", role: "ADMIN", isActive: true, archivedAt: null });
        storedHash = data.passwordHash;
        events.push("password-updated");
        return { count: 1 };
      },
    },
    authSession: {
      deleteMany: async ({ where }) => {
        assert.deepEqual(where, { userId: "admin-id" });
        events.push("sessions-revoked");
        return { count: 2 };
      },
    },
  };
  const prisma = { $transaction: async callback => callback(transaction) };
  const result = await resetAdminPassword(prisma, {
    email: " ADMIN@EXAMPLE.TEST ",
    password: replacementPassword,
  });

  assert.deepEqual(result, { sessionsRevoked: 2 });
  assert.deepEqual(events, ["locked", "password-updated", "sessions-revoked"]);
  assert.notEqual(storedHash, previousHash);
  assert.equal(await verifyPassword(replacementPassword, storedHash), true);
  assert.equal(storedHash.includes(replacementPassword), false);
});

test("password reset rejects invalid passwords and non-active administrators before mutation", async () => {
  let mutationCount = 0;
  const prisma = {
    $transaction: async callback => callback({
      $executeRaw: async () => {},
      user: {
        findUnique: async () => ({ id: "member-id", role: "MEMBER", isActive: true, archivedAt: null }),
        updateMany: async () => { mutationCount += 1; return { count: 1 }; },
      },
      authSession: { deleteMany: async () => { mutationCount += 1; return { count: 0 }; } },
    }),
  };

  await assert.rejects(resetAdminPassword(prisma, {
    email: "admin@example.test",
    password: "too short",
  }), /15–128 character password/);
  await assert.rejects(resetAdminPassword(prisma, {
    email: "member@example.test",
    password: replacementPassword,
  }), /active administrator/);
  assert.equal(mutationCount, 0);
});
