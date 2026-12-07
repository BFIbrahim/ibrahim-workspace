import { Injectable } from "@nestjs/common";
import type { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { getWorkspaceWorkDate, WORKSPACE_TIME_ZONE } from "../lib/workspace-date.js";
import type { PerformanceListQuery } from "../validators/performance.schemas.js";

const evaluationSelect = {
  id: true,
  evaluationDate: true,
  goodPoints: true,
  improvementAreas: true,
  workQuality: true,
  communicationQuality: true,
  taskCompletion: true,
  overallObservation: true,
  rating: true,
  createdAt: true,
  updatedAt: true,
  developer: { select: { id: true, name: true } },
  project: { select: { id: true, name: true } },
  evaluator: { select: { id: true, name: true } },
  _count: { select: { revisions: true } },
} satisfies Prisma.DailyEvaluationSelect;

function wasAssignedOnDate(events: Array<{ kind: string; occurredAt: Date }>, workDate: Date, timeZone: string) {
  let assigned = false;
  let workedThatDay = false;
  for (const event of events) {
    const eventDate = getWorkspaceWorkDate(event.occurredAt, timeZone);
    if (eventDate < workDate) {
      assigned = event.kind === "ASSIGNED";
      continue;
    }
    if (eventDate > workDate) break;
    if (assigned) workedThatDay = true;
    if (event.kind === "ASSIGNED") {
      assigned = true;
      workedThatDay = true;
    } else if (assigned) {
      workedThatDay = true;
      assigned = false;
    }
  }
  if (assigned) workedThatDay = true;
  return workedThatDay;
}

@Injectable()
export class PerformanceRepository {
  constructor(private readonly prisma: PrismaService) {}

  async options(workDate: Date, transaction?: Prisma.TransactionClient, timeZone = WORKSPACE_TIME_ZONE) {
    if (transaction) return this.findOptions(transaction, workDate, timeZone);
    return this.prisma.client.$transaction(tx => this.findOptions(tx, workDate, timeZone));
  }

  async list(query: PerformanceListQuery, monthStart: Date, nextMonthStart: Date) {
    const where: Prisma.DailyEvaluationWhereInput = {
      archivedAt: null,
      evaluationDate: { gte: monthStart, lt: nextMonthStart },
      OR: [
        { projectId: null },
        { project: { is: { excludeFromDeveloperFeedback: false } } },
      ],
    };
    if (query.developerId) where.developerId = query.developerId;
    return this.prisma.client.$transaction(async transaction => {
      const monthFilter: Prisma.DailyEvaluationWhereInput = {
        archivedAt: null,
        evaluationDate: { gte: monthStart, lt: nextMonthStart },
        OR: [
          { projectId: null },
          { project: { is: { excludeFromDeveloperFeedback: false } } },
        ],
      };
      const [total, items, developers] = await Promise.all([
        transaction.dailyEvaluation.count({ where }),
        transaction.dailyEvaluation.findMany({
          where,
          select: evaluationSelect,
          orderBy: [{ evaluationDate: "desc" }, { createdAt: "desc" }, { id: "asc" }],
          skip: (query.page - 1) * query.pageSize,
          take: query.pageSize,
        }),
        transaction.developer.findMany({
          where: { evaluations: { some: monthFilter } },
          orderBy: [{ name: "asc" }, { id: "asc" }],
          select: { id: true, name: true },
        }),
      ]);
      return { items, total, page: query.page, pageSize: query.pageSize, developers };
    });
  }

  async findEditable(id: string, transaction: Prisma.TransactionClient) {
    return transaction.dailyEvaluation.findFirst({
      where: { id, archivedAt: null },
    });
  }

  revisions(id: string) {
    return this.prisma.client.$transaction(async transaction => {
      const evaluation = await transaction.dailyEvaluation.findFirst({
        where: {
          id,
          archivedAt: null,
          OR: [
            { projectId: null },
            { project: { is: { excludeFromDeveloperFeedback: false } } },
          ],
        },
        select: { id: true },
      });
      if (!evaluation) return null;
      return transaction.dailyEvaluationRevision.findMany({
        where: { evaluationId: id },
        orderBy: [{ revisionNumber: "desc" }],
        select: {
          id: true,
          revisionNumber: true,
          snapshot: true,
          createdAt: true,
          changedBy: { select: { id: true, name: true } },
        },
      });
    });
  }

  private async findOptions(transaction: Prisma.TransactionClient, workDate: Date, timeZone: string) {
    const [assignments, tasks] = await Promise.all([
      transaction.projectAssignment.findMany({
        where: { project: { excludeFromDeveloperFeedback: false } },
        orderBy: [{ project: { name: "asc" } }, { developer: { name: "asc" } }, { id: "asc" }],
        select: {
          developer: { select: { id: true, name: true } },
          project: { select: { id: true, name: true } },
          events: { orderBy: [{ occurredAt: "asc" }, { id: "asc" }], select: { kind: true, occurredAt: true } },
        },
      }),
      transaction.dailyTask.findMany({
        where: { archivedAt: null, developerId: { not: null }, dailyWorkLog: { workDate } },
        select: {
          developer: { select: { id: true, name: true } },
          project: { select: { id: true, name: true, excludeFromDeveloperFeedback: true } },
        },
      }),
    ]);

    const developers = new Map<string, {
      id: string;
      name: string;
      generalEvidence: boolean;
      projects: Map<string, { id: string; name: string }>;
    }>();
    const getDeveloper = (developer: { id: string; name: string }) => {
      let result = developers.get(developer.id);
      if (!result) {
        result = { ...developer, generalEvidence: false, projects: new Map() };
        developers.set(developer.id, result);
      }
      return result;
    };

    for (const assignment of assignments) {
      if (!wasAssignedOnDate(assignment.events, workDate, timeZone)) continue;
      getDeveloper(assignment.developer).projects.set(assignment.project.id, assignment.project);
    }
    for (const task of tasks) {
      if (!task.developer || task.project?.excludeFromDeveloperFeedback) continue;
      const developer = getDeveloper(task.developer);
      if (task.project) developer.projects.set(task.project.id, task.project);
      else developer.generalEvidence = true;
    }

    return {
      evaluationDate: workDate,
      developers: [...developers.values()]
        .map(({ projects, ...developer }) => ({
          ...developer,
          projects: [...projects.values()].sort((left, right) => left.name.localeCompare(right.name)),
        }))
        .sort((left, right) => left.name.localeCompare(right.name)),
    };
  }
}
