import { Injectable } from "@nestjs/common";
import type { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import type { DeveloperHistoryQuery, DeveloperListQuery } from "../validators/developer.schemas.js";

const developerListSelect = {
  id: true,
  name: true,
  email: true,
  isActive: true,
  archivedAt: true,
  updatedAt: true,
  _count: { select: { assignments: { where: { isActive: true } }, tasks: { where: { archivedAt: null } } } },
} satisfies Prisma.DeveloperSelect;

const developerDetailSelect = {
  id: true,
  name: true,
  email: true,
  contactInformation: true,
  internalNotes: true,
  isActive: true,
  archivedAt: true,
  createdAt: true,
  updatedAt: true,
  createdBy: { select: { name: true } },
  assignments: {
    where: { isActive: true, project: { archivedAt: null } },
    orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
    select: {
      id: true,
      project: { select: { id: true, name: true, status: true } },
    },
  },
} satisfies Prisma.DeveloperSelect;

@Injectable()
export class DevelopersRepository {
  constructor(private readonly prisma: PrismaService) {}

  list(query: DeveloperListQuery) {
    const where: Prisma.DeveloperWhereInput = {};
    if (query.archived === "active") where.archivedAt = null;
    if (query.archived === "archived") where.archivedAt = { not: null };
    if (query.status === "active") where.isActive = true;
    if (query.status === "inactive") where.isActive = false;
    if (query.search) {
      where.OR = [
        { name: { contains: query.search, mode: "insensitive" } },
        { email: { contains: query.search, mode: "insensitive" } },
      ];
    }

    return this.prisma.client.$transaction(async transaction => {
      const [total, items] = await Promise.all([
        transaction.developer.count({ where }),
        transaction.developer.findMany({
          where,
          select: developerListSelect,
          orderBy: [{ name: "asc" }, { id: "asc" }],
          skip: (query.page - 1) * query.pageSize,
          take: query.pageSize,
        }),
      ]);
      return { items, total, page: query.page, pageSize: query.pageSize };
    });
  }

  async detail(id: string) {
    return this.prisma.client.developer.findUnique({
      where: { id },
      select: developerDetailSelect,
    });
  }

  history(id: string, query: DeveloperHistoryQuery) {
    return this.prisma.client.$transaction(async transaction => {
      const where = { assignment: { developerId: id } };
      const [total, items] = await Promise.all([
        transaction.projectAssignmentEvent.count({ where }),
        transaction.projectAssignmentEvent.findMany({
          where,
          orderBy: [{ occurredAt: "desc" }, { id: "asc" }],
          skip: (query.page - 1) * query.pageSize,
          take: query.pageSize,
          select: {
            id: true,
            kind: true,
            occurredAt: true,
            actor: { select: { name: true } },
            assignment: {
              select: {
                id: true,
                project: { select: { id: true, name: true } },
              },
            },
          },
        }),
      ]);
      return { items, total, page: query.page, pageSize: query.pageSize };
    });
  }
}
