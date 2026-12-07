import { Injectable } from "@nestjs/common";
import type { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import type { ProjectHistoryQuery, ProjectListQuery } from "../validators/project.schemas.js";

const projectListSelect = {
  id: true,
  name: true,
  clientName: true,
  status: true,
  priority: true,
  progress: true,
  deadline: true,
  clientStatus: true,
  excludeFromDeveloperFeedback: true,
  lastUpdateAt: true,
  updatedAt: true,
} satisfies Prisma.ProjectSelect;

const projectDetailSelect = {
  id: true,
  name: true,
  clientName: true,
  websiteUrl: true,
  description: true,
  status: true,
  priority: true,
  startDate: true,
  deadline: true,
  progress: true,
  lastUpdateAt: true,
  nextAction: true,
  clientStatus: true,
  internalNotes: true,
  excludeFromDeveloperFeedback: true,
  archivedAt: true,
  createdAt: true,
  updatedAt: true,
  createdBy: { select: { name: true } },
} satisfies Prisma.ProjectSelect;

@Injectable()
export class ProjectsRepository {
  constructor(private readonly prisma: PrismaService) {}

  list(query: ProjectListQuery) {
    const where: Prisma.ProjectWhereInput = {};
    if (query.archived === "active") where.archivedAt = null;
    if (query.archived === "archived") where.archivedAt = { not: null };
    if (query.status) where.status = query.status;
    if (query.priority) where.priority = query.priority;
    if (query.clientStatus) where.clientStatus = query.clientStatus;
    if (query.search) {
      where.OR = [
        { name: { contains: query.search, mode: "insensitive" } },
        { clientName: { contains: query.search, mode: "insensitive" } },
      ];
    }

    return this.prisma.client.$transaction(async transaction => {
      const [total, items] = await Promise.all([
        transaction.project.count({ where }),
        transaction.project.findMany({
          where,
          select: projectListSelect,
          orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
          skip: (query.page - 1) * query.pageSize,
          take: query.pageSize,
        }),
      ]);
      return { items, total, page: query.page, pageSize: query.pageSize };
    });
  }

  async detail(id: string, history: ProjectHistoryQuery) {
    return this.prisma.client.$transaction(async transaction => {
      const project = await transaction.project.findUnique({
        where: { id },
        select: projectDetailSelect,
      });
      if (!project) return null;

      const where = { projectId: id };
      const [total, items] = await Promise.all([
        transaction.projectUpdate.count({ where }),
        transaction.projectUpdate.findMany({
          where,
          take: history.pageSize,
          skip: (history.page - 1) * history.pageSize,
          orderBy: [{ createdAt: "desc" }, { id: "asc" }],
          select: {
            id: true,
            kind: true,
            note: true,
            previousStatus: true,
            newStatus: true,
            previousProgress: true,
            newProgress: true,
            changes: true,
            createdAt: true,
            actor: { select: { name: true } },
          },
        }),
      ]);
      return {
        project,
        history: { items, total, page: history.page, pageSize: history.pageSize },
      };
    });
  }
}
