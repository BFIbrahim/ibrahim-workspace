import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import { createHash } from "node:crypto";
import { Prisma } from "../generated/prisma/client.js";
import { AuthService, publicUserSelect } from "../auth/auth.service.js";
import type { AuthUser } from "../auth/auth.types.js";
import { hashPassword, verifyPassword } from "../auth/password.js";
import { PrismaService } from "../prisma/prisma.service.js";
import type {
  AccountUpdateInput,
  CreateAccountInput,
  ProfileUpdateInput,
  WorkspaceSettingsInput,
} from "./settings.schemas.js";

const safeAccountSelect = {
  ...publicUserSelect,
  isActive: true,
  createdAt: true,
  updatedAt: true,
} as const;
const sessionDigest = (sessionId: string) => createHash("sha256").update(sessionId).digest("hex");

@Injectable()
export class SettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
  ) {}

  async profile(userId: string) {
    const user = await this.prisma.client.user.findFirst({
      where: { id: userId, isActive: true, archivedAt: null },
      select: publicUserSelect,
    });
    if (!user) throw new NotFoundException("Account not found.");
    return user;
  }

  async updateProfile(userId: string, input: ProfileUpdateInput) {
    try {
      return await this.prisma.client.user.update({
        where: { id: userId },
        data: input,
        select: publicUserSelect,
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ConflictException("That email address is already in use.");
      }
      throw error;
    }
  }

  async changePassword(userId: string, sessionId: string, currentPassword: string, newPassword: string) {
    await this.auth.limit(`password-change:${userId}`, 5);
    const user = await this.prisma.client.user.findUnique({
      where: { id: userId },
      select: { passwordHash: true, isActive: true, archivedAt: true },
    });
    if (!user || !user.isActive || user.archivedAt || !(await verifyPassword(currentPassword, user.passwordHash))) {
      throw new UnauthorizedException("Current password is incorrect.");
    }
    const passwordHash = await hashPassword(newPassword);
    await this.prisma.client.$transaction(async transaction => {
      await transaction.user.update({ where: { id: userId }, data: { passwordHash } });
      await transaction.authSession.deleteMany({
        where: { userId, tokenHash: { not: sessionDigest(sessionId) } },
      });
    });
    return { updated: true };
  }

  getWorkspace() {
    return this.prisma.client.workspaceSettings.findUniqueOrThrow({
      where: { id: 1 },
      select: { timeZone: true, updatedAt: true },
    });
  }

  async workspaceTimeZone() {
    return (await this.getWorkspace()).timeZone;
  }

  updateWorkspace(input: WorkspaceSettingsInput) {
    return this.prisma.client.workspaceSettings.update({
      where: { id: 1 },
      data: { timeZone: input.timeZone },
      select: { timeZone: true, updatedAt: true },
    });
  }

  accounts() {
    return this.prisma.client.user.findMany({
      where: { archivedAt: null },
      orderBy: [{ role: "asc" }, { name: "asc" }, { id: "asc" }],
      select: safeAccountSelect,
    });
  }

  async createAccount(input: CreateAccountInput) {
    try {
      return await this.prisma.client.user.create({
        data: {
          name: input.name,
          email: input.email,
          passwordHash: await hashPassword(input.password),
          role: input.role,
        },
        select: safeAccountSelect,
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ConflictException("That email address is already in use.");
      }
      throw error;
    }
  }

  async updateAccount(actor: AuthUser, id: string, input: AccountUpdateInput) {
    return this.prisma.client.$transaction(async transaction => {
      await transaction.$executeRaw`SELECT pg_advisory_xact_lock(706120028)`;
      const current = await transaction.user.findFirst({
        where: { id, archivedAt: null },
        select: { id: true, role: true, isActive: true },
      });
      if (!current) throw new NotFoundException("Account not found.");
      if (actor.id === id &&
          ((input.role !== undefined && input.role !== current.role) || input.isActive === false)) {
        throw new BadRequestException("You cannot change your own role or deactivate your own account.");
      }
      const removesActiveAdmin = current.role === "ADMIN" && current.isActive &&
        (input.role !== undefined && input.role !== "ADMIN" || input.isActive === false);
      if (removesActiveAdmin) {
        const activeAdmins = await transaction.user.count({
          where: { role: "ADMIN", isActive: true, archivedAt: null },
        });
        if (activeAdmins <= 1) throw new ConflictException("The last active administrator cannot be demoted or deactivated.");
      }
      try {
        const updated = await transaction.user.update({
          where: { id },
          data: input,
          select: safeAccountSelect,
        });
        if (input.isActive === false) {
          await transaction.authSession.deleteMany({ where: { userId: id } });
        }
        return updated;
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
          throw new ConflictException("That email address is already in use.");
        }
        throw error;
      }
    });
  }

  async resetAccountPassword(actorId: string, id: string, password: string) {
    if (actorId === id) throw new BadRequestException("Use the change-password form for your own account.");
    await this.auth.limit(`admin-password-reset:${actorId}`, 10);
    const passwordHash = await hashPassword(password);
    return this.prisma.client.$transaction(async transaction => {
      const updated = await transaction.user.updateMany({
        where: { id, archivedAt: null },
        data: { passwordHash },
      });
      if (updated.count !== 1) throw new NotFoundException("Account not found.");
      await transaction.authSession.deleteMany({ where: { userId: id } });
      return { updated: true };
    });
  }
}
