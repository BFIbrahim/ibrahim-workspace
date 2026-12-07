import { test } from "node:test";
import assert from "node:assert/strict";
import { DashboardService, getWorkspaceWorkDate } from "../dist/dashboard/dashboard.service.js";

test("workspace work date follows Asia/Dhaka midnight boundaries", () => {
  assert.equal(getWorkspaceWorkDate(new Date("2026-12-06T17:59:59.999Z")).toISOString(), "2026-12-06T00:00:00.000Z");
  assert.equal(getWorkspaceWorkDate(new Date("2026-12-06T18:00:00.000Z")).toISOString(), "2026-12-07T00:00:00.000Z");
});

test("member dashboard returns only that member's daily work summary", async () => {
  const prisma = {
    client: {
      dailyWorkLog: {
        findFirst: async () => ({
          status: "OPEN",
          workPlan: "Prepare the weekly report",
          startedAt: new Date("2026-12-06T02:00:00.000Z"),
          endedAt: null,
          tasks: [
            { status: "NOT_STARTED" },
            { status: "IN_PROGRESS" },
            { status: "COMPLETED" },
            { status: "BLOCKED" },
          ],
        }),
      },
      project: { count: async () => assert.fail("Member dashboard must not query workspace projects.") },
    },
  };
  const dashboard = new DashboardService(prisma, { workspaceTimeZone: async () => "Asia/Dhaka" });
  assert.deepEqual(await dashboard.getOverview({
    id: "member-id",
    name: "Member",
    email: "member@example.test",
    role: "MEMBER",
  }), {
    scope: "personal",
    timeZone: "Asia/Dhaka",
    today: {
      status: "OPEN",
      workPlan: "Prepare the weekly report",
      startedAt: new Date("2026-12-06T02:00:00.000Z"),
      endedAt: null,
      tasks: { total: 4, pending: 1, active: 1, completed: 1, blocked: 1 },
    },
  });
});

test("admin dashboard combines real workspace totals with recent records", async () => {
  const prisma = {
    client: {
      dailyWorkLog: { findFirst: async () => null },
      project: { count: async ({ where }) => where.status === "COMPLETED" ? 1 : where.status ? 3 : 4 },
      developer: { count: async () => 3 },
      dailyTask: { count: async ({ where }) => where.status === "IN_PROGRESS" ? 2 : 5 },
      clientCommunication: { count: async () => 1 },
      projectUpdate: { findMany: async () => [{ id: "update-id", project: { name: "Website" } }] },
      dailyEvaluation: { findMany: async () => [{ id: "evaluation-id", developer: { name: "Alex" } }] },
    },
  };
  const dashboard = new DashboardService(prisma, { workspaceTimeZone: async () => "Asia/Dhaka" });
  assert.deepEqual(await dashboard.getOverview({
    id: "admin-id",
    name: "Admin",
    email: "admin@example.test",
    role: "ADMIN",
  }), {
    scope: "workspace",
    timeZone: "Asia/Dhaka",
    metrics: {
      totalProjects: 4,
      activeProjects: 3,
      completedProjects: 1,
      activeDevelopers: 3,
      pendingTasks: 5,
      activeTasks: 2,
      pendingClientResponses: 1,
    },
    today: null,
    recentProjectUpdates: [{ id: "update-id", project: { name: "Website" } }],
    recentEvaluations: [{ id: "evaluation-id", developer: { name: "Alex" } }],
  });
});
