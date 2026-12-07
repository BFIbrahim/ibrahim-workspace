import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import type { Prisma } from "../generated/prisma/client.js";
import type { AuthUser } from "../auth/auth.types.js";
import { formatWorkspaceDate, getWorkspaceWorkDate } from "../lib/workspace-date.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { PerformanceRepository } from "../repositories/performance.repository.js";
import { SettingsService } from "../settings/settings.service.js";
import type {
  PerformanceCreateInput,
  PerformanceListQuery,
  PerformanceUpdateInput,
} from "../validators/performance.schemas.js";

const observationFields = [
  "goodPoints",
  "improvementAreas",
  "workQuality",
  "communicationQuality",
  "taskCompletion",
  "overallObservation",
  "rating",
] as const;

function isEligible(
  options: Awaited<ReturnType<PerformanceRepository["options"]>>,
  developerId: string,
  projectId: string | null,
) {
  return options.developers.some(developer =>
    developer.id === developerId &&
    (projectId
      ? developer.projects.some(project => project.id === projectId)
      : developer.generalEvidence),
  );
}

function toSnapshot(value: {
  developerId: string;
  projectId: string | null;
  evaluatorId: string;
  evaluationDate: Date;
  goodPoints: string | null;
  improvementAreas: string | null;
  workQuality: string | null;
  communicationQuality: string | null;
  taskCompletion: string | null;
  overallObservation: string;
  rating: number | null;
  createdAt: Date;
  updatedAt: Date;
}): Prisma.InputJsonObject {
  return JSON.parse(JSON.stringify({
    ...value,
    evaluationDate: formatWorkspaceDate(value.evaluationDate),
  })) as Prisma.InputJsonObject;
}

@Injectable()
export class PerformanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly repository: PerformanceRepository,
    private readonly settings: SettingsService,
  ) {}

  async list(query: PerformanceListQuery) {
    const timeZone = await this.settings.workspaceTimeZone();
    const today = getWorkspaceWorkDate(new Date(), timeZone);
    const month = query.month ?? formatWorkspaceDate(today).slice(0, 7);
    const [year, monthNumber] = month.split("-").map(Number);
    const monthStart = new Date(Date.UTC(year, monthNumber - 1, 1));
    const nextMonthStart = new Date(Date.UTC(year, monthNumber, 1));
    return this.repository.list(query, monthStart, nextMonthStart);
  }

  async options(date?: Date) {
    const timeZone = await this.settings.workspaceTimeZone();
    const workDate = date ?? getWorkspaceWorkDate(new Date(), timeZone);
    if (workDate > getWorkspaceWorkDate(new Date(), timeZone)) throw new BadRequestException("Future performance dates are not available.");
    return this.repository.options(workDate, undefined, timeZone);
  }

  async create(input: PerformanceCreateInput, evaluator: AuthUser) {
    const projectId = input.projectId ?? null;
    const timeZone = await this.settings.workspaceTimeZone();
    this.assertWorkDate(input.evaluationDate, timeZone);
    return this.prisma.client.$transaction(async transaction => {
      await this.lockTargets(transaction, input.developerId, projectId);
      const options = await this.repository.options(input.evaluationDate, transaction, timeZone);
      if (!isEligible(options, input.developerId, projectId)) {
        throw new ConflictException("This developer has no eligible recorded work for the selected date and project.");
      }
      return transaction.dailyEvaluation.create({
        data: {
          developerId: input.developerId,
          projectId,
          evaluatorId: evaluator.id,
          evaluationDate: input.evaluationDate,
          goodPoints: input.goodPoints ?? null,
          improvementAreas: input.improvementAreas ?? null,
          workQuality: input.workQuality ?? null,
          communicationQuality: input.communicationQuality ?? null,
          taskCompletion: input.taskCompletion ?? null,
          overallObservation: input.overallObservation,
          rating: input.rating ?? null,
        },
        select: {
          id: true,
          evaluationDate: true,
          overallObservation: true,
          rating: true,
          developer: { select: { id: true, name: true } },
          project: { select: { id: true, name: true } },
        },
      });
    });
  }

  async update(id: string, input: PerformanceUpdateInput, evaluator: AuthUser) {
    const timeZone = await this.settings.workspaceTimeZone();
    return this.prisma.client.$transaction(async transaction => {
      await transaction.$queryRaw`SELECT "id" FROM "DailyEvaluation" WHERE "id" = ${id} FOR UPDATE`;
      const previous = await this.repository.findEditable(id, transaction);
      if (!previous) throw new NotFoundException("Performance evaluation not found.");

      const nextDeveloperId = input.developerId ?? previous.developerId;
      const nextProjectId = Object.hasOwn(input, "projectId") ? input.projectId ?? null : previous.projectId;
      const nextDate = input.evaluationDate ?? previous.evaluationDate;
      this.assertWorkDate(nextDate, timeZone);
      await this.lockTargets(transaction, nextDeveloperId, nextProjectId);
      const options = await this.repository.options(nextDate, transaction, timeZone);
      if (!isEligible(options, nextDeveloperId, nextProjectId)) {
        throw new ConflictException("This developer has no eligible recorded work for the selected date and project.");
      }

      const data: Prisma.DailyEvaluationUpdateInput = {};
      if (Object.hasOwn(input, "developerId")) data.developer = { connect: { id: nextDeveloperId } };
      if (Object.hasOwn(input, "projectId")) {
        data.project = nextProjectId ? { connect: { id: nextProjectId } } : { disconnect: true };
      }
      if (Object.hasOwn(input, "evaluationDate")) data.evaluationDate = nextDate;
      for (const field of observationFields) {
        if (Object.hasOwn(input, field)) Object.assign(data, { [field]: input[field] });
      }
      const changed =
        nextDeveloperId !== previous.developerId ||
        nextProjectId !== previous.projectId ||
        nextDate.getTime() !== previous.evaluationDate.getTime() ||
        observationFields.some(field => Object.hasOwn(input, field) && input[field] !== previous[field]);
      if (!changed) return previous;

      const revisionNumber = await transaction.dailyEvaluationRevision.count({ where: { evaluationId: id } }) + 1;
      await transaction.dailyEvaluationRevision.create({
        data: {
          evaluationId: id,
          revisionNumber,
          changedById: evaluator.id,
          snapshot: toSnapshot(previous),
        },
      });
      return transaction.dailyEvaluation.update({
        where: { id },
        data,
        select: {
          id: true,
          evaluationDate: true,
          overallObservation: true,
          rating: true,
          developer: { select: { id: true, name: true } },
          project: { select: { id: true, name: true } },
        },
      });
    });
  }

  async revisions(id: string) {
    const revisions = await this.repository.revisions(id);
    if (!revisions) throw new NotFoundException("Performance evaluation not found.");
    return revisions;
  }

  private assertWorkDate(date: Date, timeZone: string) {
    if (date > getWorkspaceWorkDate(new Date(), timeZone)) throw new BadRequestException("Future performance dates are not available.");
  }

  private async lockTargets(transaction: Prisma.TransactionClient, developerId: string, projectId: string | null) {
    if (projectId) {
      await transaction.$queryRaw`SELECT "id" FROM "Project" WHERE "id" = ${projectId} FOR UPDATE`;
    }
    await transaction.$queryRaw`SELECT "id" FROM "Developer" WHERE "id" = ${developerId} FOR UPDATE`;
  }
}
