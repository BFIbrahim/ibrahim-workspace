import { test } from "node:test";
import assert from "node:assert/strict";
import { DevelopersRepository } from "../dist/repositories/developers.repository.js";
import { DevelopersService } from "../dist/developers/developers.service.js";
import { ProjectAssignmentsService } from "../dist/projects/project-assignments.service.js";
import {
  assignDeveloperSchema,
  developerCreateSchema,
  developerListQuerySchema,
  developerUpdateSchema,
} from "../dist/validators/developer.schemas.js";

const actorId = "6d65ae5f-313c-46c1-8c74-c33a78c0f431";
const developerId = "f9bdd861-11fd-4f75-a034-f78e777349a4";
const projectId = "81a22b74-9581-4f4e-9e2b-5fae10eb2128";
const assignmentId = "83c3ed03-46e5-4db4-b4b2-cd6357091944";

function makeDeveloper(overrides = {}) {
  return {
    id: developerId,
    createdById: actorId,
    name: "Rahim",
    email: "rahim@example.test",
    contactInformation: null,
    internalNotes: null,
    isActive: true,
    archivedAt: null,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    ...overrides,
  };
}

function developerServiceHarness(options = {}) {
  const developer = makeDeveloper(options.developer);
  const assignments = options.assignments ?? [];
  const events = [];
  const transaction = {
    $queryRaw: async () => [],
    developer: {
      findUnique: async () => ({ ...developer }),
      findFirst: async () => developer.archivedAt === null ? { ...developer } : null,
      update: async ({ data }) => Object.assign(developer, data, { updatedAt: new Date() }),
    },
    projectAssignment: {
      findMany: async ({ where }) => assignments.filter(item => item.developerId === where.developerId && item.isActive).map(({ id }) => ({ id })),
      updateMany: async ({ where, data }) => {
        const active = assignments.filter(item => item.developerId === where.developerId && item.isActive);
        for (const assignment of active) Object.assign(assignment, data);
        return { count: active.length };
      },
    },
    projectAssignmentEvent: {
      createMany: async ({ data }) => { events.push(...data); return { count: data.length }; },
    },
  };
  const prisma = {
    client: {
      $transaction: callback => callback(transaction),
      developer: {
        create: async ({ data, select }) => {
          assert.equal(data.createdById, actorId);
          assert.equal(select.passwordHash, undefined);
          return { ...developer, ...data };
        },
      },
    },
  };
  const repository = { detail: async () => ({ ...developer }), list: async query => query, history: async (_id, query) => query };
  return {
    service: new DevelopersService(prisma, repository),
    developer,
    assignments,
    events,
  };
}

function assignmentServiceHarness(options = {}) {
  const project = { id: projectId, archivedAt: options.projectArchivedAt ?? null };
  const developer = { id: developerId };
  const assignment = options.assignment ?? null;
  const events = [];
  const transaction = {
    $queryRaw: async () => [],
    project: {
      findUnique: async () => ({ id: project.id, archivedAt: project.archivedAt }),
      findFirst: async () => project.archivedAt === null ? { id: project.id } : null,
    },
    developer: {
      findFirst: async () => options.developerActive === false ? null : developer,
    },
    projectAssignment: {
      findUnique: async () => assignment,
      create: async ({ data }) => Object.assign({ id: assignmentId }, data, { isActive: true }),
      update: async ({ data }) => Object.assign(assignment, data),
      findMany: async () => options.currentAssignments ?? [],
    },
    projectAssignmentEvent: {
      create: async ({ data }) => { events.push(data); return data; },
      count: async () => events.length,
      findMany: async () => events,
    },
  };
  const prisma = { client: { $transaction: callback => callback(transaction) } };
  return { service: new ProjectAssignmentsService(prisma), assignment, events, project };
}

test("developer schemas normalize email and reject invalid or unknown fields", () => {
  const input = developerCreateSchema.parse({
    name: "  Rahim  ",
    email: " RAHIM@EXAMPLE.TEST ",
  });
  assert.equal(input.name, "Rahim");
  assert.equal(input.email, "rahim@example.test");
  assert.equal(developerCreateSchema.safeParse({ name: "Rahim", email: "not-an-email" }).success, false);
  assert.equal(developerCreateSchema.safeParse({ name: "Rahim", isActive: false }).success, false);
  assert.equal(developerUpdateSchema.safeParse({}).success, false);
  assert.equal(assignDeveloperSchema.safeParse({ developerId: "invalid" }).success, false);
  assert.equal(developerListQuerySchema.safeParse({ page: "1001" }).success, false);
});

test("developer creation records its manager without creating a login account", async () => {
  const { service } = developerServiceHarness();
  const input = developerCreateSchema.parse({
    name: "Karim",
    email: null,
    contactInformation: null,
    internalNotes: null,
  });
  const created = await service.create(input, actorId);
  assert.equal(created.createdById, actorId);
  assert.equal(created.userId, undefined);
});

test("deactivation/archive unassign current projects with actor history; reactivation does not reassign", async () => {
  const currentAssignment = { id: assignmentId, developerId, isActive: true };
  const { service, developer, assignments, events } = developerServiceHarness({ assignments: [currentAssignment] });

  await service.changeState(developerId, actorId, "deactivate");
  assert.equal(developer.isActive, false);
  assert.equal(assignments[0].isActive, false);
  assert.deepEqual(events.map(event => event.kind), ["UNASSIGNED"]);
  assert.equal(events[0].actorId, actorId);

  await service.changeState(developerId, actorId, "reactivate");
  assert.equal(developer.isActive, true);
  assert.equal(assignments[0].isActive, false);
  await assert.rejects(service.changeState(developerId, actorId, "reactivate"), /cannot be reactivated/i);
});

test("archiving makes a developer inactive, and restore does not reactivate the profile", async () => {
  const { service, developer } = developerServiceHarness({ developer: { isActive: false } });
  await service.changeState(developerId, actorId, "archive");
  assert.equal(developer.isActive, false);
  assert.ok(developer.archivedAt instanceof Date);
  await service.changeState(developerId, actorId, "restore");
  assert.equal(developer.archivedAt, null);
  assert.equal(developer.isActive, false);
});

test("developer directory applies active/search filters and stable pagination", async () => {
  const query = developerListQuerySchema.parse({
    search: "rahim",
    status: "active",
    archived: "active",
    page: "2",
    pageSize: "10",
  });
  let listArgs;
  let countArgs;
  const prisma = {
    client: {
      $transaction: callback => callback({
        developer: {
          count: async args => { countArgs = args; return 11; },
          findMany: async args => { listArgs = args; return [{ id: developerId }]; },
        },
      }),
    },
  };
  const result = await new DevelopersRepository(prisma).list(query);
  assert.equal(result.total, 11);
  assert.equal(listArgs.skip, 10);
  assert.equal(listArgs.take, 10);
  assert.equal(listArgs.where.isActive, true);
  assert.equal(listArgs.where.archivedAt, null);
  assert.equal(listArgs.where.OR[0].name.contains, "rahim");
  assert.deepEqual(countArgs.where, listArgs.where);
});

test("daily assignment changes append events and cannot be duplicated or assigned to an inactive developer", async () => {
  const reusableAssignment = { id: assignmentId, projectId, developerId, isActive: false };
  const { service, events } = assignmentServiceHarness({ assignment: reusableAssignment });
  await service.assign(projectId, developerId, actorId);
  assert.equal(reusableAssignment.isActive, true);
  assert.equal(events[0].kind, "ASSIGNED");
  assert.equal(events[0].actorId, actorId);

  await assert.rejects(service.assign(projectId, developerId, actorId), /already assigned/i);
  await service.unassign(projectId, developerId, actorId);
  assert.equal(reusableAssignment.isActive, false);
  assert.deepEqual(events.map(event => event.kind), ["ASSIGNED", "UNASSIGNED"]);

  const inactive = assignmentServiceHarness({ developerActive: false });
  await assert.rejects(inactive.service.assign(projectId, developerId, actorId), /Active developer not found/);
});

test("archived projects reject new developer assignments", async () => {
  const { service } = assignmentServiceHarness({ projectArchivedAt: new Date() });
  await assert.rejects(service.assign(projectId, developerId, actorId), /archived/);
});
