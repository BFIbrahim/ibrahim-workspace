import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service.js";
import type { DeveloperHistoryQuery } from "../validators/developer.schemas.js";

@Injectable()
export class ProjectAssignmentsService {
  constructor(private readonly prisma: PrismaService) {}

  list(projectId: string, history: DeveloperHistoryQuery) {
    return this.prisma.client.$transaction(async transaction => {
      const project = await transaction.project.findUnique({
        where: { id: projectId },
        select: { id: true, archivedAt: true },
      });
      if (!project) throw new NotFoundException("Project not found.");

      const [active, total, events] = await Promise.all([
        transaction.projectAssignment.findMany({
          where: { projectId, isActive: true, developer: { isActive: true, archivedAt: null } },
          orderBy: [{ developer: { name: "asc" } }, { id: "asc" }],
          select: {
            id: true,
            developer: { select: { id: true, name: true, email: true } },
          },
        }),
        transaction.projectAssignmentEvent.count({ where: { assignment: { projectId } } }),
        transaction.projectAssignmentEvent.findMany({
          where: { assignment: { projectId } },
          orderBy: [{ occurredAt: "desc" }, { id: "asc" }],
          skip: (history.page - 1) * history.pageSize,
          take: history.pageSize,
          select: {
            id: true,
            kind: true,
            occurredAt: true,
            actor: { select: { name: true } },
            assignment: {
              select: {
                developer: { select: { id: true, name: true } },
              },
            },
          },
        }),
      ]);
      return {
        archived: project.archivedAt !== null,
        active,
        history: { items: events, total, page: history.page, pageSize: history.pageSize },
      };
    });
  }

  assign(projectId: string, developerId: string, actorId: string) {
    return this.prisma.client.$transaction(async transaction => {
      await transaction.$queryRaw`SELECT "id" FROM "Project" WHERE "id" = ${projectId} FOR UPDATE`;
      const project = await transaction.project.findFirst({ where: { id: projectId, archivedAt: null } });
      if (!project) throw new NotFoundException("Project not found or is archived.");

      await transaction.$queryRaw`SELECT "id" FROM "Developer" WHERE "id" = ${developerId} FOR UPDATE`;
      const developer = await transaction.developer.findFirst({
        where: { id: developerId, isActive: true, archivedAt: null },
        select: { id: true },
      });
      if (!developer) throw new NotFoundException("Active developer not found.");

      const existing = await transaction.projectAssignment.findUnique({
        where: { projectId_developerId: { projectId, developerId } },
      });
      if (existing?.isActive) throw new ConflictException("Developer is already assigned to this project.");

      const assignment = existing
        ? await transaction.projectAssignment.update({
            where: { id: existing.id },
            data: { isActive: true },
          })
        : await transaction.projectAssignment.create({
            data: { projectId, developerId },
          });
      await transaction.projectAssignmentEvent.create({
        data: { assignmentId: assignment.id, actorId, kind: "ASSIGNED" },
      });
      return assignment;
    });
  }

  unassign(projectId: string, developerId: string, actorId: string) {
    return this.prisma.client.$transaction(async transaction => {
      await transaction.$queryRaw`SELECT "id" FROM "Project" WHERE "id" = ${projectId} FOR UPDATE`;
      const assignment = await transaction.projectAssignment.findUnique({
        where: { projectId_developerId: { projectId, developerId } },
      });
      if (!assignment?.isActive) throw new NotFoundException("Active project assignment not found.");
      await transaction.projectAssignment.update({
        where: { id: assignment.id },
        data: { isActive: false },
      });
      await transaction.projectAssignmentEvent.create({
        data: { assignmentId: assignment.id, actorId, kind: "UNASSIGNED" },
      });
      return { id: assignment.id, isActive: false };
    });
  }
}
