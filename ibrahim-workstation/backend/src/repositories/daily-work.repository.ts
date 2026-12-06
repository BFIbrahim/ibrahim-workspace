import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service.js";

const taskSelect = {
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
  updatedAt: true,
};

@Injectable()
export class DailyWorkRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findDay(userId: string, workDate: Date) {
    const log = await this.prisma.client.dailyWorkLog.findUnique({
      where: { userId_workDate: { userId, workDate } },
      select: {
        id: true,
        workDate: true,
        timeZone: true,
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
        updatedAt: true,
        tasks: {
          where: { archivedAt: null },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          select: taskSelect,
        },
        carriedTasks: {
          where: { task: { archivedAt: null } },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          select: {
            fromLog: { select: { workDate: true } },
            task: { select: taskSelect },
          },
        },
      },
    });
    if (!log) return null;

    const { carriedTasks, ...day } = log;
    const tasks = [
      ...log.tasks.map(task => ({ ...task, carriedFrom: null as Date | null })),
      ...carriedTasks.map(entry => ({ ...entry.task, carriedFrom: entry.fromLog.workDate })),
    ].sort((left, right) => left.createdAt.getTime() - right.createdAt.getTime() || left.id.localeCompare(right.id));
    return { ...day, tasks };
  }

  async findCarryForwardCandidates(userId: string, beforeDate: Date) {
    const tasks = await this.prisma.client.dailyTask.findMany({
      where: {
        archivedAt: null,
        status: { not: "COMPLETED" },
        dailyWorkLog: { userId, workDate: { lt: beforeDate } },
      },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: {
        ...taskSelect,
        dailyWorkLog: { select: { id: true, workDate: true } },
        carryForwards: {
          select: { toLog: { select: { id: true, workDate: true } } },
        },
      },
    });

    return tasks.flatMap(task => {
      const { dailyWorkLog, carryForwards, ...details } = task;
      const latestLog = [dailyWorkLog, ...carryForwards.map(item => item.toLog)]
        .sort((left, right) => right.workDate.getTime() - left.workDate.getTime())[0];
      if (!latestLog || latestLog.workDate >= beforeDate) return [];
      return [{
        ...details,
        sourceLogId: latestLog.id,
        sourceWorkDate: latestLog.workDate,
        originalWorkDate: dailyWorkLog.workDate,
      }];
    });
  }
}
