import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import type { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { ProjectsRepository } from "../repositories/projects.repository.js";
import type {
  ProjectCreateInput,
  ProjectHistoryQuery,
  ProjectListQuery,
  ProjectUpdateInput,
} from "../validators/project.schemas.js";

const mutableFields = [
  "name",
  "clientName",
  "websiteUrl",
  "description",
  "status",
  "priority",
  "startDate",
  "deadline",
  "progress",
  "nextAction",
  "clientStatus",
  "internalNotes",
  "excludeFromDeveloperFeedback",
] as const;

type MutableProjectField = typeof mutableFields[number];

function historyValue(value: unknown): unknown {
  return value instanceof Date ? value.toISOString().slice(0, 10) : value;
}

function historyObject(value: object): Prisma.InputJsonObject {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonObject;
}

function sameValue(left: unknown, right: unknown) {
  if (left instanceof Date && right instanceof Date) return left.getTime() === right.getTime();
  return left === right;
}

@Injectable()
export class ProjectsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly repository: ProjectsRepository,
  ) {}

  list(query: ProjectListQuery) {
    return this.repository.list(query);
  }

  async detail(id: string, history: ProjectHistoryQuery) {
    const result = await this.repository.detail(id, history);
    if (!result) throw new NotFoundException("Project not found.");
    return result;
  }

  create(input: ProjectCreateInput, actorId: string) {
    return this.prisma.client.$transaction(async transaction => {
      const project = await transaction.project.create({
        data: {
          createdById: actorId,
          name: input.name,
          clientName: input.clientName,
          websiteUrl: input.websiteUrl ?? null,
          description: input.description ?? null,
          status: input.status,
          priority: input.priority,
          startDate: input.startDate ?? null,
          deadline: input.deadline ?? null,
          progress: input.progress,
          nextAction: input.nextAction ?? null,
          clientStatus: input.clientStatus,
          internalNotes: input.internalNotes ?? null,
          excludeFromDeveloperFeedback: input.excludeFromDeveloperFeedback,
        },
      });
      const snapshot = Object.fromEntries(mutableFields.map(field => [field, historyValue(project[field])]));
      await transaction.projectUpdate.create({
        data: {
          projectId: project.id,
          actorId,
          kind: "CREATED",
          newStatus: project.status,
          newProgress: project.progress,
          changes: historyObject(snapshot),
        },
      });
      return project;
    });
  }

  update(id: string, input: ProjectUpdateInput, actorId: string) {
    return this.prisma.client.$transaction(async transaction => {
      await transaction.$queryRaw`SELECT "id" FROM "Project" WHERE "id" = ${id} AND "archivedAt" IS NULL FOR UPDATE`;
      const previous = await transaction.project.findFirst({ where: { id, archivedAt: null } });
      if (!previous) throw new NotFoundException("Project not found.");

      const nextStartDate = input.startDate === undefined ? previous.startDate : input.startDate;
      const nextDeadline = input.deadline === undefined ? previous.deadline : input.deadline;
      if (nextStartDate && nextDeadline && nextDeadline < nextStartDate) {
        throw new BadRequestException("Deadline cannot be before the start date.");
      }

      const changedFields: MutableProjectField[] = [];
      const data: Prisma.ProjectUpdateInput = {};
      for (const field of mutableFields) {
        if (!Object.hasOwn(input, field)) continue;
        const nextValue = input[field];
        if (sameValue(previous[field], nextValue)) continue;
        Object.assign(data, { [field]: nextValue });
        changedFields.push(field);
      }
      if (changedFields.length === 0) return previous;

      const updated = await transaction.project.update({
        where: { id },
        data: { ...data, lastUpdateAt: new Date() },
      });
      const detailsFields = changedFields.filter(field => field !== "status" && field !== "progress");
      if (changedFields.includes("status")) {
        await transaction.projectUpdate.create({
          data: {
            projectId: id,
            actorId,
            kind: "STATUS_CHANGED",
            previousStatus: previous.status,
            newStatus: updated.status,
          },
        });
      }
      if (changedFields.includes("progress")) {
        await transaction.projectUpdate.create({
          data: {
            projectId: id,
            actorId,
            kind: "PROGRESS_CHANGED",
            previousProgress: previous.progress,
            newProgress: updated.progress,
          },
        });
      }
      if (detailsFields.length > 0) {
        const changes = Object.fromEntries(detailsFields.map(field => [
          field,
          { from: historyValue(previous[field]), to: historyValue(updated[field]) },
        ]));
        await transaction.projectUpdate.create({
          data: {
            projectId: id,
            actorId,
            kind: "DETAILS_CHANGED",
            changes: historyObject(changes),
          },
        });
      }
      return updated;
    });
  }

  archive(id: string, actorId: string) {
    return this.setArchived(id, actorId, true);
  }

  restore(id: string, actorId: string) {
    return this.setArchived(id, actorId, false);
  }

  private setArchived(id: string, actorId: string, archive: boolean) {
    return this.prisma.client.$transaction(async transaction => {
      await transaction.$queryRaw`SELECT "id" FROM "Project" WHERE "id" = ${id} FOR UPDATE`;
      const previous = await transaction.project.findUnique({ where: { id } });
      if (!previous || (archive ? previous.archivedAt !== null : previous.archivedAt === null)) {
        throw new NotFoundException("Project not found.");
      }
      const occurredAt = new Date();
      if (archive) {
        const assignments = await transaction.projectAssignment.findMany({
          where: { projectId: id, isActive: true },
          select: { id: true },
        });
        if (assignments.length > 0) {
          await transaction.projectAssignment.updateMany({
            where: { projectId: id, isActive: true },
            data: { isActive: false },
          });
          await transaction.projectAssignmentEvent.createMany({
            data: assignments.map(assignment => ({
              assignmentId: assignment.id,
              actorId,
              kind: "UNASSIGNED",
            })),
          });
        }
      }
      const updated = await transaction.project.update({
        where: { id },
        data: { archivedAt: archive ? occurredAt : null, lastUpdateAt: occurredAt },
      });
      await transaction.projectUpdate.create({
        data: {
          projectId: id,
          actorId,
          kind: archive ? "ARCHIVED" : "RESTORED",
          changes: historyObject({
            archivedAt: {
              from: historyValue(previous.archivedAt),
              to: archive ? historyValue(occurredAt) : null,
            },
          }),
        },
      });
      return updated;
    });
  }
}
