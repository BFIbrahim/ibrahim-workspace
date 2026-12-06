import { Injectable, NotFoundException } from "@nestjs/common";
import type { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { DevelopersRepository } from "../repositories/developers.repository.js";
import type {
  DeveloperCreateInput,
  DeveloperHistoryQuery,
  DeveloperListQuery,
  DeveloperUpdateInput,
} from "../validators/developer.schemas.js";

@Injectable()
export class DevelopersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly repository: DevelopersRepository,
  ) {}

  list(query: DeveloperListQuery) {
    return this.repository.list(query);
  }

  async detail(id: string) {
    const developer = await this.repository.detail(id);
    if (!developer) throw new NotFoundException("Developer not found.");
    const [taskCounts, recentTasks] = await Promise.all([
      this.prisma.client.dailyTask.groupBy({
        by: ["status"],
        where: { developerId: id, archivedAt: null },
        _count: { _all: true },
      }),
      this.prisma.client.dailyTask.findMany({
        where: { developerId: id, archivedAt: null },
        take: 10,
        orderBy: [{ dailyWorkLog: { workDate: "desc" } }, { updatedAt: "desc" }],
        select: {
          id: true,
          title: true,
          status: true,
          updatedAt: true,
          dailyWorkLog: { select: { workDate: true } },
          project: { select: { id: true, name: true } },
        },
      }),
    ]);
    return {
      developer,
      taskCounts: Object.fromEntries(taskCounts.map(row => [row.status, row._count._all])),
      recentTasks,
    };
  }

  history(id: string, query: DeveloperHistoryQuery) {
    return this.repository.history(id, query);
  }

  create(input: DeveloperCreateInput, actorId: string) {
    return this.prisma.client.developer.create({
      data: {
        ...input,
        email: input.email ?? null,
        contactInformation: input.contactInformation ?? null,
        internalNotes: input.internalNotes ?? null,
        createdById: actorId,
      },
      select: {
        id: true,
        name: true,
        email: true,
        contactInformation: true,
        internalNotes: true,
        isActive: true,
        archivedAt: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  }

  update(id: string, input: DeveloperUpdateInput) {
    return this.prisma.client.$transaction(async transaction => {
      const previous = await transaction.developer.findFirst({ where: { id, archivedAt: null } });
      if (!previous) throw new NotFoundException("Developer not found.");
      const data: Prisma.DeveloperUpdateInput = {};
      if (Object.hasOwn(input, "name")) data.name = input.name;
      if (Object.hasOwn(input, "email")) data.email = input.email;
      if (Object.hasOwn(input, "contactInformation")) data.contactInformation = input.contactInformation;
      if (Object.hasOwn(input, "internalNotes")) data.internalNotes = input.internalNotes;
      return transaction.developer.update({
        where: { id },
        data,
        select: {
          id: true,
          name: true,
          email: true,
          contactInformation: true,
          internalNotes: true,
          isActive: true,
          archivedAt: true,
          createdAt: true,
          updatedAt: true,
        },
      });
    });
  }

  changeState(id: string, actorId: string, action: "deactivate" | "reactivate" | "archive" | "restore") {
    return this.prisma.client.$transaction(async transaction => {
      await transaction.$queryRaw`SELECT "id" FROM "Developer" WHERE "id" = ${id} FOR UPDATE`;
      const previous = await transaction.developer.findUnique({ where: { id } });
      if (!previous) throw new NotFoundException("Developer not found.");

      if (action === "deactivate" && (!previous.isActive || previous.archivedAt)) {
        throw new NotFoundException("Developer is not active.");
      }
      if (action === "reactivate" && (previous.isActive || previous.archivedAt)) {
        throw new NotFoundException("Developer cannot be reactivated.");
      }
      if (action === "archive" && previous.archivedAt) throw new NotFoundException("Developer is already archived.");
      if (action === "restore" && !previous.archivedAt) throw new NotFoundException("Developer is not archived.");

      const now = new Date();
      const updated = await transaction.developer.update({
        where: { id },
        data: action === "deactivate"
          ? { isActive: false }
          : action === "reactivate"
            ? { isActive: true }
            : action === "archive"
              ? { isActive: false, archivedAt: now }
              : { archivedAt: null },
        select: {
          id: true,
          name: true,
          email: true,
          contactInformation: true,
          internalNotes: true,
          isActive: true,
          archivedAt: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      if (action === "deactivate" || action === "archive") {
        const assignments = await transaction.projectAssignment.findMany({
          where: { developerId: id, isActive: true },
          select: { id: true },
        });
        if (assignments.length > 0) {
          await transaction.projectAssignment.updateMany({
            where: { developerId: id, isActive: true },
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
      return updated;
    });
  }
}
