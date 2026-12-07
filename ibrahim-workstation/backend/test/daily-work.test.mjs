import { test } from "node:test";
import assert from "node:assert/strict";
import { DailyWorkRepository } from "../dist/repositories/daily-work.repository.js";
import { DailyWorkService } from "../dist/daily-work/daily-work.service.js";
import { getWorkspaceWorkDate } from "../dist/lib/workspace-date.js";
import {
  dailyTaskCreateSchema,
  dailyTaskUpdateSchema,
  dailyWorkDateSchema,
  dailyWorkPlanSchema,
} from "../dist/validators/daily-work.schemas.js";

const user = { id: "6d65ae5f-313c-46c1-8c74-c33a78c0f431", name: "Owner", email: "owner@example.test", role: "ADMIN" };
const logId = "81a22b74-9581-4f4e-9e2b-5fae10eb2128";
const taskId = "f9bdd861-11fd-4f75-a034-f78e777349a4";

function makeLog(overrides = {}) {
  return {
    id: logId,
    userId: user.id,
    workDate: getWorkspaceWorkDate(),
    timeZone: "Asia/Dhaka",
    status: "OPEN",
    workPlan: null,
    pendingClientMessages: null,
    followUpTasks: null,
    importantNotes: null,
    problemsFaced: null,
    clientCommunicationSummary: null,
    developerUpdates: null,
    tomorrowPlan: null,
    startedAt: new Date(Date.now() - 60_000),
    endedAt: null,
    archivedAt: null,
    updatedAt: new Date(),
    ...overrides,
  };
}

function makeTask(overrides = {}) {
  return {
    id: taskId,
    dailyWorkLogId: "previous-log",
    status: "IN_PROGRESS",
    blockedReason: null,
    progressNotes: null,
    archivedAt: null,
    ...overrides,
  };
}

function makeServiceHarness(options = {}) {
  let log = options.log === undefined ? makeLog() : options.log;
  const task = options.task ?? makeTask();
  let createLogCount = 0;
  const taskUpdates = [];
  const carryForwards = [];
  const transaction = {
    $queryRaw: async () => [],
    dailyWorkLog: {
      findUnique: async ({ where }) => where.userId_workDate.userId === user.id ? log : null,
      create: async ({ data }) => {
        createLogCount += 1;
        log = {
          ...data,
          id: logId,
          status: "OPEN",
          startedAt: new Date(),
          endedAt: null,
          archivedAt: null,
          updatedAt: new Date(),
        };
        return log;
      },
      update: async ({ data }) => Object.assign(log, data, { updatedAt: new Date() }),
    },
    dailyTask: {
      findFirst: async ({ where }) => {
        if (where.dailyWorkLog?.userId && where.dailyWorkLog.userId !== (options.taskOwnerId ?? user.id)) return null;
        return task;
      },
      update: async ({ data }) => {
        taskUpdates.push(data);
        Object.assign(task, data, { updatedAt: new Date() });
        return task;
      },
    },
    dailyTaskCarryForward: {
      create: async ({ data }) => {
        carryForwards.push(data);
        task.carryForwards = [...(task.carryForwards ?? []), { toLog: { id: logId, workDate: log.workDate } }];
        return data;
      },
    },
  };
  const prisma = { client: { $transaction: callback => callback(transaction) } };
  const repository = {
    findDay: async () => log,
    findCarryForwardCandidates: async () => [],
  };
  return {
    service: new DailyWorkService(prisma, repository, { workspaceTimeZone: async () => "Asia/Dhaka" }),
    get log() { return log; },
    task,
    taskUpdates,
    carryForwards,
    get createLogCount() { return createLogCount; },
  };
}

test("daily work schemas validate workspace dates and reject unknown or invalid fields", () => {
  assert.equal(dailyWorkDateSchema.parse("2026-12-06").toISOString(), "2026-12-06T00:00:00.000Z");
  assert.equal(dailyWorkDateSchema.safeParse("2026-02-30").success, false);
  assert.equal(dailyWorkPlanSchema.safeParse({}).success, false);
  assert.equal(dailyWorkPlanSchema.safeParse({ workPlan: "Today", unexpected: true }).success, false);
  assert.equal(dailyTaskCreateSchema.safeParse({ title: " " }).success, false);
  assert.equal(dailyTaskUpdateSchema.safeParse({ status: "BLOCKED", unrelated: true }).success, false);
  assert.equal(dailyTaskUpdateSchema.safeParse({}).success, false);
});

test("starting today is idempotent and an ended day cannot be restarted", async () => {
  const active = makeServiceHarness({ log: null });
  const first = await active.service.start(user);
  const second = await active.service.start(user);
  assert.equal(first.workDate, second.workDate);
  assert.equal(active.createLogCount, 1);

  const ended = makeServiceHarness({ log: makeLog({ status: "ENDED", endedAt: new Date() }) });
  await assert.rejects(ended.service.start(user), /already ended/i);
});

test("daily work logs and carry-forward tasks cannot cross user ownership", async () => {
  const otherUser = { ...user, id: "98f3f5dd-3f0e-4e78-8e89-ec87e6b414e2" };
  const logHarness = makeServiceHarness();
  await assert.rejects(
    logHarness.service.updatePlan(otherUser, logHarness.log.workDate, { workPlan: "Not mine" }),
    /start your daily work log/i,
  );
  assert.equal(logHarness.log.workPlan, null);

  const taskHarness = makeServiceHarness({ taskOwnerId: otherUser.id });
  await assert.rejects(
    taskHarness.service.carryForward(user, taskHarness.log.workDate, taskId),
    /own work history/i,
  );
  assert.equal(taskHarness.carryForwards.length, 0);
});

test("task status transitions require a blocked reason and append dated progress history", async () => {
  const harness = makeServiceHarness({ task: makeTask({ dailyWorkLogId: logId }) });
  await assert.rejects(
    harness.service.updateTask(user, harness.log.workDate, taskId, { status: "BLOCKED" }),
    /blocked/i,
  );
  assert.equal(harness.taskUpdates.length, 0);

  await harness.service.updateTask(user, harness.log.workDate, taskId, {
    status: "BLOCKED",
    blockedReason: "Waiting for a reply",
    progressNote: "Reviewed the requirements.",
  });
  assert.equal(harness.task.status, "BLOCKED");
  assert.match(harness.task.progressNotes, /\d{4}-\d{2}-\d{2} · Status changed to blocked\./);
  assert.match(harness.task.progressNotes, /Reviewed the requirements\./);

  await harness.service.updateTask(user, harness.log.workDate, taskId, { status: "COMPLETED" });
  assert.equal(harness.task.status, "COMPLETED");
  assert.ok(harness.task.completedAt instanceof Date);
  assert.match(harness.task.progressNotes, /Status changed to completed\./);
});

test("carry-forward links an unfinished personal task once without copying its source", async () => {
  const today = getWorkspaceWorkDate();
  const previousDate = new Date(today);
  previousDate.setUTCDate(previousDate.getUTCDate() - 1);
  const task = makeTask({
    dailyWorkLog: { id: "previous-log", workDate: previousDate },
    carryForwards: [],
  });
  const harness = makeServiceHarness({ task });

  await harness.service.carryForward(user, today, taskId);
  assert.deepEqual(harness.carryForwards, [{
    taskId,
    fromLogId: "previous-log",
    toLogId: logId,
  }]);

  await harness.service.carryForward(user, today, taskId);
  assert.equal(harness.carryForwards.length, 1);
});

test("ending a workday is idempotent for the same summary and freezes later edits", async () => {
  const harness = makeServiceHarness();
  const input = { problemsFaced: "None", tomorrowPlan: "Review notes" };
  await harness.service.end(user, harness.log.workDate, input);
  assert.equal(harness.log.status, "ENDED");
  assert.ok(harness.log.endedAt instanceof Date);

  await harness.service.end(user, harness.log.workDate, input);
  assert.equal(harness.log.status, "ENDED");
  await assert.rejects(harness.service.end(user, harness.log.workDate, { tomorrowPlan: "Different" }), /already ended/i);
  await assert.rejects(
    harness.service.updatePlan(user, harness.log.workDate, { workPlan: "Late edit" }),
    /already ended/i,
  );
});

test("carry-forward candidates include only tasks whose latest workday is before today", async () => {
  const today = getWorkspaceWorkDate();
  const yesterday = new Date(today);
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  const tasks = [
    {
      ...makeTask(),
      dailyWorkLog: { id: "old-log", workDate: yesterday },
      carryForwards: [],
    },
    {
      ...makeTask({ id: "another-task" }),
      dailyWorkLog: { id: "old-log", workDate: yesterday },
      carryForwards: [{ toLog: { id: logId, workDate: today } }],
    },
  ];
  const repository = new DailyWorkRepository({
    client: { dailyTask: { findMany: async () => tasks } },
  });
  const candidates = await repository.findCarryForwardCandidates(user.id, today);
  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].sourceLogId, "old-log");
  assert.equal(candidates[0].originalWorkDate.toISOString(), yesterday.toISOString());
});
