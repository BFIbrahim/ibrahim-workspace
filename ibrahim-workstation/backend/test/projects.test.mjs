import { test } from "node:test";
import assert from "node:assert/strict";
import { ProjectsRepository } from "../dist/repositories/projects.repository.js";
import { ProjectsService } from "../dist/projects/projects.service.js";
import {
  projectCreateSchema,
  projectListQuerySchema,
  projectUpdateSchema,
} from "../dist/validators/project.schemas.js";

const actorId = "6d65ae5f-313c-46c1-8c74-c33a78c0f431";
const projectId = "81a22b74-9581-4f4e-9e2b-5fae10eb2128";

function makeProject(overrides = {}) {
  return {
    id: projectId,
    createdById: actorId,
    name: "Website refresh",
    clientName: "Example Client",
    websiteUrl: null,
    description: null,
    status: "NOT_STARTED",
    priority: "MEDIUM",
    startDate: null,
    deadline: null,
    progress: 0,
    lastUpdateAt: new Date("2026-01-01T00:00:00.000Z"),
    nextAction: null,
    clientStatus: "NO_ACTION_REQUIRED",
    internalNotes: null,
    excludeFromDeveloperFeedback: false,
    archivedAt: null,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    ...overrides,
  };
}

function createService(initialProject = makeProject(), assignments = []) {
  const project = { ...initialProject };
  const events = [];
  const assignmentEvents = [];
  const transaction = {
    $queryRaw: async () => [],
    project: {
      create: async ({ data }) => Object.assign(project, data),
      findFirst: async () => project.archivedAt === null ? { ...project } : null,
      findUnique: async () => ({ ...project }),
      update: async ({ data }) => Object.assign(project, data, { updatedAt: new Date() }),
    },
    projectAssignment: {
      findMany: async ({ where }) => assignments.filter(assignment =>
        assignment.projectId === where.projectId && assignment.isActive).map(({ id }) => ({ id })),
      updateMany: async ({ where, data }) => {
        const active = assignments.filter(assignment => assignment.projectId === where.projectId && assignment.isActive);
        for (const assignment of active) Object.assign(assignment, data);
        return { count: active.length };
      },
    },
    projectAssignmentEvent: {
      createMany: async ({ data }) => { assignmentEvents.push(...data); return { count: data.length }; },
    },
    projectUpdate: {
      create: async ({ data }) => {
        events.push(data);
        return data;
      },
    },
  };
  const prisma = {
    client: {
      $transaction: callback => callback(transaction),
    },
  };
  return { service: new ProjectsService(prisma, {}), events, project, assignmentEvents, assignments };
}

test("project input is strict and validates progress and date boundaries", () => {
  const valid = projectCreateSchema.safeParse({
    name: "Website refresh",
    clientName: "Example Client",
    startDate: "2026-05-01",
    deadline: "2026-05-30",
  });
  assert.equal(valid.success, true);
  assert.ok(valid.data.startDate instanceof Date);
  assert.equal(valid.data.progress, 0);
  assert.equal(valid.data.excludeFromDeveloperFeedback, false);

  assert.equal(projectCreateSchema.safeParse({
    name: "Website refresh",
    clientName: "Example Client",
    startDate: "2026-05-30",
    deadline: "2026-05-01",
  }).success, false);
  assert.equal(projectCreateSchema.safeParse({
    name: "Website refresh",
    clientName: "Example Client",
    progress: 101,
  }).success, false);
  assert.equal(projectCreateSchema.safeParse({
    name: "Website refresh",
    clientName: "Example Client",
    unexpected: true,
  }).success, false);
  assert.equal(projectCreateSchema.safeParse({
    name: "Website refresh",
    clientName: "Example Client",
    websiteUrl: "ftp://example.invalid",
  }).success, false);
  assert.equal(projectUpdateSchema.safeParse({ excludeFromDeveloperFeedback: "true" }).success, false);
  assert.equal(projectUpdateSchema.safeParse({}).success, false);
});

test("project list parses bounded pagination and repository applies search and filters", async () => {
  const query = projectListQuerySchema.parse({
    search: "client",
    status: "IN_PROGRESS",
    priority: "HIGH",
    archived: "active",
    page: "2",
    pageSize: "10",
  });
  let countArgs;
  let listArgs;
  const prisma = {
    client: {
      $transaction: callback => callback({
        project: {
          count: async args => { countArgs = args; return 13; },
          findMany: async args => { listArgs = args; return [{ id: projectId }]; },
        },
      }),
    },
  };
  const result = await new ProjectsRepository(prisma).list(query);
  assert.equal(result.total, 13);
  assert.equal(result.page, 2);
  assert.equal(result.pageSize, 10);
  assert.equal(listArgs.skip, 10);
  assert.equal(listArgs.take, 10);
  assert.equal(listArgs.where.status, "IN_PROGRESS");
  assert.equal(listArgs.where.priority, "HIGH");
  assert.equal(listArgs.where.archivedAt, null);
  assert.equal(listArgs.where.OR[0].name.contains, "client");
  assert.deepEqual(countArgs.where, listArgs.where);
  assert.equal(projectListQuerySchema.safeParse({ page: "1001" }).success, false);
});

test("create writes the project and its initial snapshot in the same transaction", async () => {
  const { service, events } = createService();
  const input = projectCreateSchema.parse({
    name: "Website refresh",
    clientName: "Example Client",
    progress: 15,
    startDate: "2026-05-01",
  });
  const created = await service.create(input, actorId);

  assert.equal(created.createdById, actorId);
  assert.equal(events.length, 1);
  assert.equal(events[0].actorId, actorId);
  assert.equal(events[0].kind, "CREATED");
  assert.equal(events[0].newProgress, 15);
  assert.equal(events[0].changes.name, "Website refresh");
  assert.equal(events[0].changes.startDate, "2026-05-01");
});

test("updates persist status, progress, and details with attributable history", async () => {
  const { service, events, project } = createService();
  const input = projectUpdateSchema.parse({
    status: "IN_PROGRESS",
    progress: 35,
    nextAction: "Confirm the homepage design",
    excludeFromDeveloperFeedback: true,
  });
  const updated = await service.update(projectId, input, actorId);

  assert.equal(updated.status, "IN_PROGRESS");
  assert.equal(updated.progress, 35);
  assert.equal(updated.excludeFromDeveloperFeedback, true);
  assert.ok(updated.lastUpdateAt instanceof Date);
  assert.deepEqual(events.map(event => event.kind), ["STATUS_CHANGED", "PROGRESS_CHANGED", "DETAILS_CHANGED"]);
  assert.equal(events[0].previousStatus, "NOT_STARTED");
  assert.equal(events[0].newStatus, "IN_PROGRESS");
  assert.equal(events[1].previousProgress, 0);
  assert.equal(events[1].newProgress, 35);
  assert.deepEqual(events[2].changes.nextAction, { from: null, to: "Confirm the homepage design" });
  assert.ok(events.every(event => event.actorId === actorId));

  const eventCount = events.length;
  await service.update(projectId, projectUpdateSchema.parse({ progress: project.progress }), actorId);
  assert.equal(events.length, eventCount);
});

test("date relationship validation rejects invalid partial updates", async () => {
  const { service, events } = createService(makeProject({
    startDate: new Date("2026-05-01T00:00:00.000Z"),
    deadline: new Date("2026-05-30T00:00:00.000Z"),
  }));
  await assert.rejects(
    service.update(projectId, projectUpdateSchema.parse({ deadline: "2026-04-30" }), actorId),
    /Deadline cannot be before the start date/,
  );
  assert.equal(events.length, 0);
});

test("archive and restore are reversible and append distinct history entries", async () => {
  const assignment = { id: "assignment-id", projectId, isActive: true };
  const { service, events, project, assignmentEvents, assignments } = createService(makeProject(), [assignment]);
  await service.archive(projectId, actorId);
  assert.ok(project.archivedAt instanceof Date);
  assert.equal(assignments[0].isActive, false);
  assert.equal(assignmentEvents[0].kind, "UNASSIGNED");
  assert.equal(assignmentEvents[0].actorId, actorId);
  await service.restore(projectId, actorId);
  assert.equal(project.archivedAt, null);
  assert.equal(assignments[0].isActive, false);
  assert.deepEqual(events.map(event => event.kind), ["ARCHIVED", "RESTORED"]);
  assert.ok(events.every(event => event.actorId === actorId));
  await assert.rejects(service.restore(projectId, actorId), /Project not found/);
});
