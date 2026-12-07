import { Injectable } from "@nestjs/common";
import type { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import type { ReportMonthRange } from "../reports/reports.service.js";

const workTaskSelect = {
  id: true,
  title: true,
  description: true,
  status: true,
  priority: true,
  progressNotes: true,
  blockedReason: true,
  dueDate: true,
  completedAt: true,
  createdAt: true,
  project: { select: { id: true, name: true } },
} satisfies Prisma.DailyTaskSelect;

const workLogSelect = {
  id: true,
  workDate: true,
  status: true,
  workPlan: true,
  pendingClientMessages: true,
  followUpTasks: true,
  importantNotes: true,
  problemsFaced: true,
  clientCommunicationSummary: true,
  developerUpdates: true,
  tomorrowPlan: true,
  startedAt: true,
  endedAt: true,
  projects: {
    orderBy: { createdAt: "asc" },
    select: { project: { select: { id: true, name: true } } },
  },
  tasks: {
    where: { archivedAt: null },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: workTaskSelect,
  },
  carriedTasks: {
    where: { task: { archivedAt: null } },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: {
      fromLog: { select: { workDate: true } },
      task: { select: workTaskSelect },
    },
  },
} satisfies Prisma.DailyWorkLogSelect;

@Injectable()
export class ReportsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async options() {
    return this.prisma.client.$transaction(async transaction => {
      const [developers, projects] = await Promise.all([
        transaction.developer.findMany({
          orderBy: [{ name: "asc" }, { id: "asc" }],
          select: { id: true, name: true, isActive: true, archivedAt: true },
        }),
        transaction.project.findMany({
          orderBy: [{ name: "asc" }, { id: "asc" }],
          select: { id: true, name: true, status: true, archivedAt: true },
        }),
      ]);
      return { developers, projects };
    });
  }

  async monthlySummary(userId: string, range: ReportMonthRange, includeWorkspace: boolean) {
    return this.prisma.client.$transaction(async transaction => {
      const logsPromise = this.findWorkLogs(transaction, userId, range);
      if (!includeWorkspace) return { logs: await logsPromise, workspace: null };

      const [logs, activeProjects, projectUpdates, evaluations] = await Promise.all([
        logsPromise,
        transaction.project.count({ where: { archivedAt: null } }),
        transaction.projectUpdate.count({
          where: { createdAt: { gte: range.instantStart, lt: range.instantEnd } },
        }),
        transaction.dailyEvaluation.count({
          where: {
            archivedAt: null,
            evaluationDate: { gte: range.dateStart, lt: range.dateEnd },
            OR: [
              { projectId: null },
              { project: { is: { excludeFromDeveloperFeedback: false } } },
            ],
          },
        }),
      ]);
      return { logs, workspace: { activeProjects, projectUpdates, evaluations } };
    });
  }

  myWork(userId: string, range: ReportMonthRange) {
    return this.prisma.client.$transaction(transaction => this.findWorkLogs(transaction, userId, range));
  }

  async developerPerformance(developerId: string, range: ReportMonthRange) {
    return this.prisma.client.$transaction(async transaction => {
      const developer = await transaction.developer.findUnique({
        where: { id: developerId },
        select: { id: true, name: true, isActive: true, archivedAt: true },
      });
      if (!developer) return null;

      const evaluations = await transaction.dailyEvaluation.findMany({
        where: {
          developerId,
          archivedAt: null,
          evaluationDate: { gte: range.dateStart, lt: range.dateEnd },
          OR: [
            { projectId: null },
            { project: { is: { excludeFromDeveloperFeedback: false } } },
          ],
        },
        orderBy: [{ evaluationDate: "asc" }, { createdAt: "asc" }, { id: "asc" }],
        select: {
          id: true,
          evaluationDate: true,
          goodPoints: true,
          improvementAreas: true,
          workQuality: true,
          communicationQuality: true,
          taskCompletion: true,
          overallObservation: true,
          rating: true,
          project: { select: { id: true, name: true } },
          evaluator: { select: { name: true } },
        },
      });
      return { developer, evaluations, total: evaluations.length };
    });
  }

  projectReport(projectId: string, range: ReportMonthRange) {
    return this.prisma.client.project.findUnique({
      where: { id: projectId },
      select: {
        id: true,
        name: true,
        clientName: true,
        status: true,
        priority: true,
        progress: true,
        startDate: true,
        deadline: true,
        clientStatus: true,
        excludeFromDeveloperFeedback: true,
        archivedAt: true,
        assignments: {
          where: { isActive: true },
          orderBy: [{ updatedAt: "asc" }, { id: "asc" }],
          select: {
            developer: { select: { id: true, name: true } },
          },
        },
        updates: {
          where: { createdAt: { gte: range.instantStart, lt: range.instantEnd } },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          select: {
            id: true,
            kind: true,
            note: true,
            previousStatus: true,
            newStatus: true,
            previousProgress: true,
            newProgress: true,
            createdAt: true,
            actor: { select: { name: true } },
          },
        },
      },
    });
  }

  private findWorkLogs(transaction: Prisma.TransactionClient, userId: string, range: ReportMonthRange) {
    return transaction.dailyWorkLog.findMany({
      where: {
        userId,
        archivedAt: null,
        workDate: { gte: range.dateStart, lt: range.dateEnd },
      },
      orderBy: [{ workDate: "asc" }, { id: "asc" }],
      select: workLogSelect,
    });
  }
}
