import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import type { Prisma } from "../generated/prisma/client.js";
import type { AuthUser } from "../auth/auth.types.js";
import { formatWorkspaceDate, getWorkspaceWorkDate } from "../lib/workspace-date.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { DailyWorkRepository } from "../repositories/daily-work.repository.js";
import { SettingsService } from "../settings/settings.service.js";
import type {
  DailyTaskCreateInput,
  DailyTaskUpdateInput,
  DailyWorkEndInput,
  DailyWorkPlanInput,
} from "../validators/daily-work.schemas.js";

const planFields = ["workPlan", "pendingClientMessages", "followUpTasks", "importantNotes"] as const;
const endFields = ["problemsFaced", "clientCommunicationSummary", "developerUpdates", "tomorrowPlan"] as const;

@Injectable()
export class DailyWorkService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly repository: DailyWorkRepository,
    private readonly settings: SettingsService,
  ) {}

  async getDay(user: AuthUser, workDate: Date, configuredTimeZone?: string) {
    const timeZone = configuredTimeZone ?? await this.settings.workspaceTimeZone();
    const today = getWorkspaceWorkDate(new Date(), timeZone);
    if (workDate > today) throw new BadRequestException("Future daily work logs are not available.");
    const [log, candidates] = await Promise.all([
      this.repository.findDay(user.id, workDate),
      workDate.getTime() === today.getTime()
        ? this.repository.findCarryForwardCandidates(user.id, workDate)
        : Promise.resolve([]),
    ]);
    return {
      workDate: formatWorkspaceDate(workDate),
      today: formatWorkspaceDate(today),
      timeZone: log?.timeZone ?? timeZone,
      log,
      carryForwardCandidates: candidates,
    };
  }

  async start(user: AuthUser) {
    const timeZone = await this.settings.workspaceTimeZone();
    const workDate = getWorkspaceWorkDate(new Date(), timeZone);
    await this.prisma.client.$transaction(async transaction => {
      await transaction.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${user.id} FOR UPDATE`;
      const existing = await transaction.dailyWorkLog.findUnique({
        where: { userId_workDate: { userId: user.id, workDate } },
        select: { status: true, archivedAt: true },
      });
      if (existing?.archivedAt) throw new ConflictException("Today's daily work log is archived.");
      if (existing?.status === "ENDED") throw new ConflictException("Today's workday has already ended.");
      if (!existing) {
        await transaction.dailyWorkLog.create({
          data: { userId: user.id, workDate, timeZone },
        });
      }
    });
    return this.getDay(user, workDate, timeZone);
  }

  async updatePlan(user: AuthUser, workDate: Date, input: DailyWorkPlanInput) {
    await this.prisma.client.$transaction(async transaction => {
      const log = await this.lockOpenLog(transaction, user.id, workDate);
      const data: Prisma.DailyWorkLogUpdateInput = {};
      for (const field of planFields) {
        if (Object.hasOwn(input, field)) Object.assign(data, { [field]: input[field] });
      }
      await transaction.dailyWorkLog.update({ where: { id: log.id }, data });
    });
    return this.getDay(user, workDate);
  }

  async createTask(user: AuthUser, workDate: Date, input: DailyTaskCreateInput) {
    await this.prisma.client.$transaction(async transaction => {
      const log = await this.lockOpenLog(transaction, user.id, workDate);
      await transaction.dailyTask.create({
        data: {
          dailyWorkLogId: log.id,
          title: input.title,
          description: input.description ?? null,
          priority: input.priority,
          dueDate: input.dueDate ?? null,
        },
      });
    });
    return this.getDay(user, workDate);
  }

  async updateTask(user: AuthUser, workDate: Date, taskId: string, input: DailyTaskUpdateInput) {
    await this.prisma.client.$transaction(async transaction => {
      const log = await this.lockOpenLog(transaction, user.id, workDate);
      await transaction.$queryRaw`SELECT "id" FROM "DailyTask" WHERE "id" = ${taskId} FOR UPDATE`;
      const task = await transaction.dailyTask.findFirst({
        where: {
          id: taskId,
          archivedAt: null,
          OR: [
            { dailyWorkLogId: log.id },
            { carryForwards: { some: { toLogId: log.id } } },
          ],
        },
        select: { id: true, status: true, blockedReason: true, completedAt: true, progressNotes: true },
      });
      if (!task) throw new NotFoundException("Daily task not found.");

      const data: Prisma.DailyTaskUpdateInput = {};
      for (const field of ["title", "description", "priority", "blockedReason", "dueDate"] as const) {
        if (Object.hasOwn(input, field)) Object.assign(data, { [field]: input[field] });
      }
      const nextStatus = input.status ?? task.status;
      const nextBlockedReason = Object.hasOwn(input, "blockedReason") ? input.blockedReason : task.blockedReason;
      if (nextStatus === "BLOCKED" && !nextBlockedReason?.trim()) {
        throw new BadRequestException("Add a short reason when marking a task as blocked.");
      }
      if (Object.hasOwn(input, "status")) {
        data.status = nextStatus;
        if (nextStatus === "COMPLETED" && task.status !== "COMPLETED") data.completedAt = new Date();
        if (nextStatus !== "COMPLETED") data.completedAt = null;
      }
      const progressEntries: string[] = [];
      if (input.status && input.status !== task.status) {
        progressEntries.push(`${formatWorkspaceDate(workDate)} · Status changed to ${input.status.replaceAll("_", " ").toLowerCase()}.`);
      }
      if (input.progressNote) progressEntries.push(`${formatWorkspaceDate(workDate)} · ${input.progressNote}`);
      if (progressEntries.length > 0) {
        const history = [task.progressNotes, ...progressEntries].filter(Boolean).join("\n");
        if (history.length > 50000) throw new BadRequestException("This task's progress history is full. Start a new task to continue.");
        data.progressNotes = history;
      }
      await transaction.dailyTask.update({ where: { id: task.id }, data });
    });
    return this.getDay(user, workDate);
  }

  async carryForward(user: AuthUser, workDate: Date, taskId: string) {
    const timeZone = await this.settings.workspaceTimeZone();
    const today = getWorkspaceWorkDate(new Date(), timeZone);
    if (workDate.getTime() !== today.getTime()) {
      throw new BadRequestException("Tasks can only be carried into today's work log.");
    }
    await this.prisma.client.$transaction(async transaction => {
      const log = await this.lockOpenLog(transaction, user.id, workDate);
      await transaction.$queryRaw`SELECT "id" FROM "DailyTask" WHERE "id" = ${taskId} FOR UPDATE`;
      const task = await transaction.dailyTask.findFirst({
        where: {
          id: taskId,
          archivedAt: null,
          status: { not: "COMPLETED" },
          dailyWorkLog: { userId: user.id },
        },
        select: {
          dailyWorkLog: { select: { id: true, workDate: true } },
          carryForwards: { select: { toLog: { select: { id: true, workDate: true } } } },
        },
      });
      if (!task) throw new NotFoundException("An incomplete task from your own work history was not found.");

      const sourceLog = [task.dailyWorkLog, ...task.carryForwards.map(item => item.toLog)]
        .sort((left, right) => right.workDate.getTime() - left.workDate.getTime())[0];
      if (!sourceLog) throw new ConflictException("This task cannot be carried forward.");
      if (sourceLog.workDate.getTime() === workDate.getTime() && sourceLog.id === log.id) return;
      if (sourceLog.workDate >= workDate) {
        throw new ConflictException("This task is already in today's plan or has already been carried forward.");
      }
      await transaction.dailyTaskCarryForward.create({
        data: {
          taskId,
          fromLogId: sourceLog.id,
          toLogId: log.id,
        },
      });
    });
    return this.getDay(user, workDate);
  }

  async end(user: AuthUser, workDate: Date, input: DailyWorkEndInput) {
    await this.prisma.client.$transaction(async transaction => {
      const log = await this.lockLog(transaction, user.id, workDate);
      if (log.status === "ENDED") {
        const sameRequest = endFields.every(field =>
          !Object.hasOwn(input, field) || input[field] === log[field]);
        if (sameRequest) return;
        throw new ConflictException("This workday has already ended.");
      }
      const data: Prisma.DailyWorkLogUpdateInput = {
        status: "ENDED",
        endedAt: new Date(),
      };
      for (const field of endFields) {
        if (Object.hasOwn(input, field)) Object.assign(data, { [field]: input[field] });
      }
      await transaction.dailyWorkLog.update({ where: { id: log.id }, data });
    });
    return this.getDay(user, workDate);
  }

  private async lockOpenLog(transaction: Prisma.TransactionClient, userId: string, workDate: Date) {
    const log = await this.lockLog(transaction, userId, workDate);
    if (log.status !== "OPEN") throw new ConflictException("This workday has already ended and is read-only.");
    return log;
  }

  private async lockLog(transaction: Prisma.TransactionClient, userId: string, workDate: Date) {
    await transaction.$queryRaw`
      SELECT "id" FROM "DailyWorkLog"
      WHERE "userId" = ${userId} AND "workDate" = ${workDate}
      FOR UPDATE
    `;
    const log = await transaction.dailyWorkLog.findUnique({
      where: { userId_workDate: { userId, workDate } },
    });
    if (!log || log.archivedAt) throw new NotFoundException("Start your daily work log before changing it.");
    return log;
  }
}
