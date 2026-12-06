import { Injectable } from "@nestjs/common";
import type { AuthUser } from "../auth/auth.types.js";
import { PrismaService } from "../prisma/prisma.service.js";

export const WORKSPACE_TIME_ZONE = "Asia/Dhaka";

export function getWorkspaceWorkDate(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: WORKSPACE_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const value = (type: Intl.DateTimeFormatPartTypes) => parts.find(part => part.type === type)?.value;
  const year = value("year");
  const month = value("month");
  const day = value("day");
  if (!year || !month || !day) throw new Error("Could not determine the workspace date.");
  return new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
}

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async getOverview(user: AuthUser) {
    const today = getWorkspaceWorkDate();
    const todayWorkLog = await this.prisma.client.dailyWorkLog.findFirst({
      where: { userId: user.id, workDate: today },
      select: {
        status: true,
        workPlan: true,
        startedAt: true,
        endedAt: true,
        tasks: {
          where: { archivedAt: null },
          select: { status: true },
        },
      },
    });

    const todaySummary = todayWorkLog
      ? {
          status: todayWorkLog.status,
          workPlan: todayWorkLog.workPlan,
          startedAt: todayWorkLog.startedAt,
          endedAt: todayWorkLog.endedAt,
          tasks: {
            total: todayWorkLog.tasks.length,
            pending: todayWorkLog.tasks.filter(task => task.status === "NOT_STARTED").length,
            active: todayWorkLog.tasks.filter(task => task.status === "IN_PROGRESS").length,
            completed: todayWorkLog.tasks.filter(task => task.status === "COMPLETED").length,
            blocked: todayWorkLog.tasks.filter(task => task.status === "BLOCKED").length,
          },
        }
      : null;

    if (user.role === "MEMBER") {
      return { scope: "personal" as const, today: todaySummary };
    }

    const [
      totalProjects,
      activeProjects,
      completedProjects,
      activeDevelopers,
      pendingTasks,
      activeTasks,
      pendingClientResponses,
      recentProjectUpdates,
      recentEvaluations,
    ] = await Promise.all([
      this.prisma.client.project.count({ where: { archivedAt: null } }),
      this.prisma.client.project.count({
        where: { archivedAt: null, status: { in: ["NOT_STARTED", "IN_PROGRESS", "ON_HOLD"] } },
      }),
      this.prisma.client.project.count({ where: { archivedAt: null, status: "COMPLETED" } }),
      this.prisma.client.developer.count({ where: { isActive: true, archivedAt: null } }),
      this.prisma.client.dailyTask.count({ where: { archivedAt: null, status: "NOT_STARTED" } }),
      this.prisma.client.dailyTask.count({ where: { archivedAt: null, status: "IN_PROGRESS" } }),
      this.prisma.client.clientCommunication.count({
        where: { archivedAt: null, status: "AWAITING_CLIENT" },
      }),
      this.prisma.client.projectUpdate.findMany({
        take: 6,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          kind: true,
          note: true,
          previousStatus: true,
          newStatus: true,
          previousProgress: true,
          newProgress: true,
          createdAt: true,
          project: { select: { name: true } },
          actor: { select: { name: true } },
        },
      }),
      this.prisma.client.dailyEvaluation.findMany({
        where: { archivedAt: null },
        take: 5,
        orderBy: [{ evaluationDate: "desc" }, { createdAt: "desc" }],
        select: {
          id: true,
          evaluationDate: true,
          overallObservation: true,
          developer: { select: { name: true } },
        },
      }),
    ]);

    return {
      scope: "workspace" as const,
      metrics: {
        totalProjects,
        activeProjects,
        completedProjects,
        activeDevelopers,
        pendingTasks,
        activeTasks,
        pendingClientResponses,
      },
      today: todaySummary,
      recentProjectUpdates,
      recentEvaluations,
    };
  }
}
