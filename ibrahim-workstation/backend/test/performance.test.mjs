import { test } from "node:test";
import assert from "node:assert/strict";
import { PerformanceRepository } from "../dist/repositories/performance.repository.js";
import { PerformanceService } from "../dist/performance/performance.service.js";
import { getWorkspaceWorkDate } from "../dist/lib/workspace-date.js";
import {
  performanceCreateSchema,
  performanceListQuerySchema,
  performanceUpdateSchema,
} from "../dist/validators/performance.schemas.js";

const evaluator = {
  id: "6d65ae5f-313c-46c1-8c74-c33a78c0f431",
  name: "Manager",
  email: "manager@example.test",
  role: "MANAGER",
};
const developerId = "f9bdd861-11fd-4f75-a034-f78e777349a4";
const otherDeveloperId = "8135a381-c2fd-4f89-8f63-852b106f7603";
const projectId = "81a22b74-9581-4f4e-9e2b-5fae10eb2128";
const otherProjectId = "c799e2bb-b584-43ba-9fc4-677132d99d46";
const evaluationId = "9653078b-9253-4f43-9dd4-2b45719f41b3";

const workDate = getWorkspaceWorkDate();
const previousDate = new Date(workDate);
previousDate.setUTCDate(previousDate.getUTCDate() - 1);
const assignmentTime = date => new Date(date.getTime() + 8 * 60 * 60 * 1000);

function makeEvaluation(overrides = {}) {
  return {
    id: evaluationId,
    developerId,
    projectId,
    evaluatorId: evaluator.id,
    evaluationDate: workDate,
    goodPoints: "Strong collaboration",
    improvementAreas: null,
    workQuality: null,
    communicationQuality: null,
    taskCompletion: null,
    overallObservation: "Delivered the agreed work.",
    rating: null,
    archivedAt: null,
    createdAt: new Date("2026-12-01T10:00:00.000Z"),
    updatedAt: new Date("2026-12-01T10:00:00.000Z"),
    ...overrides,
  };
}

function makeOptions() {
  return {
    evaluationDate: workDate,
    developers: [
      {
        id: developerId,
        name: "Rahim",
        generalEvidence: false,
        projects: [{ id: projectId, name: "Website refresh" }],
      },
    ],
  };
}

function makeServiceHarness(initialEvaluation = makeEvaluation()) {
  const evaluation = { ...initialEvaluation };
  const revisions = [];
  let evaluationCreateData;
  const transaction = {
    $queryRaw: async () => [],
    dailyEvaluation: {
      create: async ({ data }) => {
        evaluationCreateData = data;
        Object.assign(evaluation, data, { id: evaluationId });
        return { id: evaluation.id, evaluationDate: evaluation.evaluationDate, overallObservation: evaluation.overallObservation, rating: evaluation.rating };
      },
      findFirst: async () => evaluation.archivedAt === null ? evaluation : null,
      update: async ({ data }) => {
        if (data.developer?.connect) evaluation.developerId = data.developer.connect.id;
        if (data.project?.connect) evaluation.projectId = data.project.connect.id;
        if (data.project?.disconnect) evaluation.projectId = null;
        for (const field of ["evaluationDate", "goodPoints", "improvementAreas", "workQuality", "communicationQuality", "taskCompletion", "overallObservation", "rating"]) {
          if (Object.hasOwn(data, field)) evaluation[field] = data[field];
        }
        evaluation.updatedAt = new Date();
        return evaluation;
      },
    },
    dailyEvaluationRevision: {
      count: async () => revisions.length,
      create: async ({ data }) => {
        revisions.push(data);
        return data;
      },
    },
  };
  const prisma = { client: { $transaction: callback => callback(transaction) } };
  const repository = {
    options: async () => makeOptions(),
    list: async () => ({ items: [], total: 0, page: 1, pageSize: 20, developers: [] }),
    findEditable: async () => evaluation.archivedAt === null ? evaluation : null,
    revisions: async () => revisions,
  };
  return {
    service: new PerformanceService(prisma, repository, { workspaceTimeZone: async () => "Asia/Dhaka" }),
    evaluation,
    revisions,
    get evaluationCreateData() { return evaluationCreateData; },
  };
}

test("performance schemas enforce explicit dated evidence, written observations, and manual ratings", () => {
  const input = performanceCreateSchema.parse({
    developerId,
    projectId,
    evaluationDate: "2026-12-06",
    overallObservation: "  Good work  ",
    rating: 4,
  });
  assert.equal(input.overallObservation, "Good work");
  assert.equal(input.evaluationDate.toISOString(), "2026-12-06T00:00:00.000Z");
  assert.equal(performanceCreateSchema.safeParse({
    developerId,
    projectId,
    evaluationDate: "2026-12-06",
    overallObservation: "Good work",
    rating: 6,
  }).success, false);
  assert.equal(performanceCreateSchema.safeParse({
    developerId,
    projectId,
    evaluationDate: "2026-12-06",
    overallObservation: " ",
    evaluatorId: evaluator.id,
  }).success, false);
  assert.equal(performanceUpdateSchema.safeParse({}).success, false);
  assert.equal(performanceListQuerySchema.safeParse({ month: "2026-13" }).success, false);
  assert.equal(performanceListQuerySchema.parse({ month: "2026-12", page: "2" }).page, 2);
});

test("performance options use assignment events for the selected workday, not current assignment state", async () => {
  const assignments = [
    {
      developer: { id: developerId, name: "Rahim" },
      project: { id: projectId, name: "Website refresh", excludeFromDeveloperFeedback: false },
      events: [{ kind: "ASSIGNED", occurredAt: assignmentTime(previousDate) }],
    },
    {
      developer: { id: otherDeveloperId, name: "Karim" },
      project: { id: otherProjectId, name: "Old project", excludeFromDeveloperFeedback: false },
      events: [
        { kind: "ASSIGNED", occurredAt: assignmentTime(previousDate) },
        { kind: "UNASSIGNED", occurredAt: new Date(assignmentTime(previousDate).getTime() + 60_000) },
      ],
    },
    {
      developer: { id: otherDeveloperId, name: "Karim" },
      project: { id: "292baec4-7a41-4d35-86bf-4fbbef64a836", name: "Same-day project", excludeFromDeveloperFeedback: false },
      events: [
        { kind: "ASSIGNED", occurredAt: assignmentTime(workDate) },
        { kind: "UNASSIGNED", occurredAt: new Date(assignmentTime(workDate).getTime() + 60_000) },
      ],
    },
    {
      developer: { id: "a1fd2024-31a5-4e84-b46d-1cd6f75f423b", name: "Excluded developer" },
      project: { id: "05238508-a1dd-4b6c-8738-cb0caac77d2d", name: "Opted-out project", excludeFromDeveloperFeedback: true },
      events: [{ kind: "ASSIGNED", occurredAt: assignmentTime(workDate) }],
    },
  ];
  let assignmentWhere;
  const prisma = {
    client: {
      $transaction: callback => callback({
        projectAssignment: {
          findMany: async args => {
            assignmentWhere = args.where;
            return assignments.filter(assignment => !assignment.project.excludeFromDeveloperFeedback);
          },
        },
        dailyTask: {
          findMany: async () => [
            {
              developer: { id: "bcce0312-c59d-4c61-a89b-59b43a2ed164", name: "Hasan" },
              project: null,
            },
            {
              developer: { id: "a1fd2024-31a5-4e84-b46d-1cd6f75f423b", name: "Excluded developer" },
              project: { id: "05238508-a1dd-4b6c-8738-cb0caac77d2d", name: "Opted-out project", excludeFromDeveloperFeedback: true },
            },
          ],
        },
      }),
    },
  };
  const options = await new PerformanceRepository(prisma).options(workDate);
  assert.equal(assignmentWhere.project.excludeFromDeveloperFeedback, false);
  assert.equal(options.developers.some(person => person.id === developerId && person.projects.some(project => project.id === projectId)), true);
  assert.equal(options.developers.some(person => person.id === otherDeveloperId && person.projects.some(project => project.id === otherProjectId)), false);
  assert.equal(options.developers.some(person => person.projects.some(project => project.name === "Same-day project")), true);
  assert.equal(options.developers.find(person => person.name === "Hasan").generalEvidence, true);
  assert.equal(options.developers.some(person => person.name === "Excluded developer"), false);
});

test("monthly performance queries filter by date and developer and omit archived or opted-out evaluations", async () => {
  let evaluationWhere;
  let developerWhere;
  const transaction = {
    dailyEvaluation: {
      count: async ({ where }) => {
        evaluationWhere = where;
        return 0;
      },
      findMany: async ({ where }) => {
        assert.deepEqual(where, evaluationWhere);
        return [];
      },
    },
    developer: {
      findMany: async ({ where }) => {
        developerWhere = where;
        return [];
      },
    },
  };
  const prisma = { client: { $transaction: callback => callback(transaction) } };
  const query = performanceListQuerySchema.parse({
    month: "2026-12",
    page: "2",
    pageSize: "10",
    developerId,
  });
  const result = await new PerformanceRepository(prisma).list(
    query,
    new Date("2026-12-01T00:00:00.000Z"),
    new Date("2027-01-01T00:00:00.000Z"),
  );

  assert.equal(result.page, 2);
  assert.equal(evaluationWhere.archivedAt, null);
  assert.deepEqual(evaluationWhere.evaluationDate, {
    gte: new Date("2026-12-01T00:00:00.000Z"),
    lt: new Date("2027-01-01T00:00:00.000Z"),
  });
  assert.equal(evaluationWhere.developerId, developerId);
  assert.deepEqual(evaluationWhere.OR, [
    { projectId: null },
    { project: { is: { excludeFromDeveloperFeedback: false } } },
  ]);
  assert.equal(developerWhere.evaluations.some.archivedAt, null);
  assert.deepEqual(developerWhere.evaluations.some.evaluationDate, evaluationWhere.evaluationDate);
  assert.deepEqual(developerWhere.evaluations.some.OR, evaluationWhere.OR);
});

test("creating an evaluation records its manager and requires evidence for that date/project", async () => {
  const harness = makeServiceHarness();
  await harness.service.create({
    developerId,
    projectId,
    evaluationDate: workDate,
    overallObservation: "Delivered the agreed work.",
    rating: 4,
  }, evaluator);
  assert.equal(harness.evaluationCreateData.evaluatorId, evaluator.id);
  assert.equal(harness.evaluationCreateData.developerId, developerId);
  assert.equal(harness.evaluationCreateData.projectId, projectId);
  assert.equal(harness.evaluationCreateData.rating, 4);

  await assert.rejects(harness.service.create({
    developerId: otherDeveloperId,
    projectId,
    evaluationDate: workDate,
    overallObservation: "Unattributed feedback.",
  }, evaluator), /no eligible recorded work/i);
});

test("evaluation corrections preserve the previous observation and actor as a revision", async () => {
  const harness = makeServiceHarness();
  await harness.service.update(evaluationId, { overallObservation: "Corrected with verified details." }, evaluator);
  assert.equal(harness.evaluation.overallObservation, "Corrected with verified details.");
  assert.equal(harness.revisions.length, 1);
  assert.equal(harness.revisions[0].changedById, evaluator.id);
  assert.equal(harness.revisions[0].revisionNumber, 1);
  assert.equal(harness.revisions[0].snapshot.overallObservation, "Delivered the agreed work.");

  await harness.service.update(evaluationId, { overallObservation: "Corrected with verified details." }, evaluator);
  assert.equal(harness.revisions.length, 1);
});

test("future evaluations are rejected and a projectless evaluation needs a dated personal task", async () => {
  const harness = makeServiceHarness();
  const future = new Date(workDate);
  future.setUTCDate(future.getUTCDate() + 1);
  await assert.rejects(harness.service.create({
    developerId,
    projectId,
    evaluationDate: future,
    overallObservation: "Future work.",
  }, evaluator), /future performance dates/i);

  await assert.rejects(harness.service.create({
    developerId,
    evaluationDate: workDate,
    overallObservation: "No linked task.",
  }, evaluator), /no eligible recorded work/i);
});
