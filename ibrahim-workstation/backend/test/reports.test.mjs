import { test } from "node:test";
import assert from "node:assert/strict";
import { ReportsRepository } from "../dist/repositories/reports.repository.js";
import { getReportMonthRange, ReportsService } from "../dist/reports/reports.service.js";

const workspaceSettings = { workspaceTimeZone: async () => "Asia/Dhaka" };
const member = {
  id: "3d2c7720-f744-45ac-b8df-3975a63f5c2e",
  name: "Member",
  email: "member@example.test",
  role: "MEMBER",
};

const manager = {
  ...member,
  id: "b2e7564a-0b41-497f-96d2-af6f8291351c",
  role: "MANAGER",
};

test("report month bounds include Dhaka timestamp boundaries and calendar-date bounds", () => {
  const range = getReportMonthRange("2026-12");
  assert.equal(range.dateStart.toISOString(), "2026-12-01T00:00:00.000Z");
  assert.equal(range.dateEnd.toISOString(), "2027-01-01T00:00:00.000Z");
  assert.equal(range.instantStart.toISOString(), "2026-11-30T18:00:00.000Z");
  assert.equal(range.instantEnd.toISOString(), "2026-12-31T18:00:00.000Z");
  assert.throws(() => getReportMonthRange("2026-13"), /valid report month/i);
});

test("monthly summary keeps member work personal and skips workspace-wide queries", async () => {
  let observed;
  const repository = {
    monthlySummary: async (userId, range, includeWorkspace) => {
      observed = { userId, range, includeWorkspace };
      return {
        logs: [
          {
            status: "ENDED",
            tasks: [{ status: "COMPLETED" }, { status: "BLOCKED" }],
          },
          {
            status: "OPEN",
            tasks: [{ status: "NOT_STARTED" }, { status: "IN_PROGRESS" }],
          },
        ],
        workspace: null,
      };
    },
  };
  const report = await new ReportsService(repository, workspaceSettings).monthlySummary(member, "2026-12");
  assert.equal(observed.userId, member.id);
  assert.equal(observed.includeWorkspace, false);
  assert.equal(report.work.daysLogged, 2);
  assert.equal(report.work.daysEnded, 1);
  assert.deepEqual(report.work.taskCounts, {
    total: 4,
    notStarted: 1,
    inProgress: 1,
    completed: 1,
    blocked: 1,
  });
  assert.equal(report.workspace, null);
});

test("management summary includes workspace metrics while work remains scoped to the requester", async () => {
  let observed;
  const repository = {
    monthlySummary: async (userId, _range, includeWorkspace) => {
      observed = { userId, includeWorkspace };
      return {
        logs: [],
        workspace: { activeProjects: 3, projectUpdates: 4, evaluations: 2 },
      };
    },
  };
  const report = await new ReportsService(repository, workspaceSettings).monthlySummary(manager, "2026-12");
  assert.deepEqual(observed, { userId: manager.id, includeWorkspace: true });
  assert.deepEqual(report.workspace, { activeProjects: 3, projectUpdates: 4, evaluations: 2 });
  assert.equal(report.work.daysLogged, 0);
});

test("my-work repository query always scopes monthly logs to the authenticated user", async () => {
  let query;
  const transaction = {
    dailyWorkLog: {
      findMany: async input => {
        query = input;
        return [];
      },
    },
  };
  const prisma = { client: { $transaction: callback => callback(transaction) } };
  await new ReportsRepository(prisma).myWork(member.id, getReportMonthRange("2026-12"));
  assert.equal(query.where.userId, member.id);
  assert.equal(query.where.archivedAt, null);
  assert.equal(query.where.workDate.gte.toISOString(), "2026-12-01T00:00:00.000Z");
  assert.equal(query.where.workDate.lt.toISOString(), "2027-01-01T00:00:00.000Z");
});
