import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service.js";
import type { DiscordReconcileOutcome, DiscordUpdateKind } from "../validators/discord-updates.schemas.js";

const reconcileAfterMs = 30_000;

@Injectable()
export class DiscordUpdatesRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findDay(userId: string, workDate: Date) {
    return this.prisma.client.dailyWorkLog.findFirst({
      where: { userId, workDate, archivedAt: null },
      select: {
        id: true,
        workDate: true,
        status: true,
        user: { select: { name: true } },
        projects: {
          orderBy: { createdAt: "asc" },
          select: { project: { select: { name: true } } },
        },
        tasks: {
          where: { archivedAt: null },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          select: { title: true, status: true },
        },
        workPlan: true,
        developerUpdates: true,
        tomorrowPlan: true,
        discordUpdates: {
          orderBy: { createdAt: "asc" },
          select: {
            id: true,
            kind: true,
            content: true,
            status: true,
            sentAt: true,
            lastAttemptAt: true,
            errorCode: true,
            errorMessage: true,
            uncertainDelivery: true,
            updatedAt: true,
            attempts: {
              orderBy: { attemptNumber: "asc" },
              select: {
                id: true,
                attemptNumber: true,
                status: true,
                startedAt: true,
                finishedAt: true,
                httpStatus: true,
                errorCode: true,
                errorMessage: true,
                uncertainDelivery: true,
              },
            },
          },
        },
      },
    });
  }

  async claimAttempt(userId: string, workDate: Date, kind: DiscordUpdateKind, content: string) {
    return this.prisma.client.$transaction(async transaction => {
      await transaction.$queryRaw`
        SELECT "id" FROM "DailyWorkLog"
        WHERE "userId" = ${userId} AND "workDate" = ${workDate} AND "archivedAt" IS NULL
        FOR UPDATE
      `;
      const log = await transaction.dailyWorkLog.findFirst({
        where: { userId, workDate, archivedAt: null },
        select: { id: true, status: true },
      });
      if (!log) throw new NotFoundException("Start your daily work log before sending an update.");
      if (kind === "END_OF_DAY" && log.status !== "ENDED") {
        throw new ConflictException("End your workday before sending an end-of-day update.");
      }

      const existing = await transaction.discordUpdate.findUnique({
        where: { dailyWorkLogId_kind: { dailyWorkLogId: log.id, kind } },
        select: {
          id: true,
          status: true,
          uncertainDelivery: true,
          attempts: {
            orderBy: { attemptNumber: "desc" },
            take: 1,
            select: { attemptNumber: true },
          },
        },
      });
      if (existing?.status === "SENT") throw new ConflictException("This update has already been delivered.");
      if (existing?.status === "PENDING") throw new ConflictException("A delivery is already in progress or needs reconciliation.");
      if (existing?.uncertainDelivery) {
        throw new ConflictException("Check Discord and reconcile the uncertain delivery before retrying.");
      }

      const attemptNumber = (existing?.attempts[0]?.attemptNumber ?? 0) + 1;
      const update = existing
        ? await transaction.discordUpdate.update({
            where: { id: existing.id },
            data: {
              content,
              status: "PENDING",
              sentAt: null,
              lastAttemptAt: new Date(),
              errorCode: null,
              errorMessage: null,
              uncertainDelivery: false,
            },
            select: { id: true },
          })
        : await transaction.discordUpdate.create({
            data: {
              dailyWorkLogId: log.id,
              requestedById: userId,
              kind,
              content,
              status: "PENDING",
              lastAttemptAt: new Date(),
            },
            select: { id: true },
          });
      const attempt = await transaction.discordDeliveryAttempt.create({
        data: {
          discordUpdateId: update.id,
          requestedById: userId,
          attemptNumber,
          content,
          status: "PENDING",
        },
        select: { id: true },
      });
      return { updateId: update.id, attemptId: attempt.id };
    });
  }

  async completeAttempt(
    attemptId: string,
    result: { httpStatus: number } | { errorCode: string; errorMessage: string; httpStatus: number | null; uncertain: boolean },
  ) {
    return this.prisma.client.$transaction(async transaction => {
      const attempt = await transaction.discordDeliveryAttempt.findUnique({
        where: { id: attemptId },
        select: { id: true, discordUpdateId: true, status: true },
      });
      if (!attempt || attempt.status !== "PENDING") {
        throw new ConflictException("The delivery attempt is no longer pending.");
      }
      const finishedAt = new Date();
      if ("httpStatus" in result && !("errorCode" in result)) {
        await transaction.discordDeliveryAttempt.update({
          where: { id: attempt.id },
          data: { status: "SENT", finishedAt, httpStatus: result.httpStatus },
        });
        return transaction.discordUpdate.update({
          where: { id: attempt.discordUpdateId },
          data: {
            status: "SENT",
            sentAt: finishedAt,
            lastAttemptAt: finishedAt,
            errorCode: null,
            errorMessage: null,
            uncertainDelivery: false,
          },
          select: { id: true, status: true },
        });
      }

      await transaction.discordDeliveryAttempt.update({
        where: { id: attempt.id },
        data: {
          status: "FAILED",
          finishedAt,
          httpStatus: result.httpStatus,
          errorCode: result.errorCode,
          errorMessage: result.errorMessage,
          uncertainDelivery: result.uncertain,
        },
      });
      return transaction.discordUpdate.update({
        where: { id: attempt.discordUpdateId },
        data: {
          status: "FAILED",
          sentAt: null,
          lastAttemptAt: finishedAt,
          errorCode: result.errorCode,
          errorMessage: result.errorMessage,
          uncertainDelivery: result.uncertain,
        },
        select: { id: true, status: true },
      });
    });
  }

  async reconcile(userId: string, updateId: string, outcome: DiscordReconcileOutcome) {
    return this.prisma.client.$transaction(async transaction => {
      await transaction.$queryRaw`
        SELECT "id" FROM "DiscordUpdate"
        WHERE "id" = ${updateId} AND "requestedById" = ${userId}
        FOR UPDATE
      `;
      const update = await transaction.discordUpdate.findFirst({
        where: { id: updateId, requestedById: userId },
        select: {
          id: true,
          status: true,
          uncertainDelivery: true,
          attempts: {
            orderBy: { attemptNumber: "desc" },
            take: 1,
            select: { id: true, status: true, startedAt: true },
          },
        },
      });
      if (!update) throw new NotFoundException("Discord update not found.");
      const latestAttempt = update.attempts[0];
      const stalePending = update.status === "PENDING" &&
        latestAttempt?.status === "PENDING" &&
        Date.now() - latestAttempt.startedAt.getTime() >= reconcileAfterMs;
      if (!update.uncertainDelivery && !stalePending) {
        throw new ConflictException("Only a delivery with an uncertain outcome can be reconciled.");
      }
      if (!latestAttempt) throw new ConflictException("The update has no delivery attempt to reconcile.");

      const reconciledAt = new Date();
      const delivered = outcome === "VERIFIED_DELIVERED";
      if (latestAttempt.status === "PENDING") {
        await transaction.discordDeliveryAttempt.update({
          where: { id: latestAttempt.id },
          data: {
            status: "FAILED",
            finishedAt: reconciledAt,
            errorCode: "MANUAL_RECONCILIATION",
            errorMessage: "The delivery outcome was manually reconciled.",
            uncertainDelivery: true,
          },
        });
      }
      await transaction.discordUpdate.update({
        where: { id: update.id },
        data: {
          status: delivered ? "SENT" : "FAILED",
          sentAt: delivered ? reconciledAt : null,
          errorCode: delivered ? "MANUALLY_CONFIRMED_DELIVERED" : "MANUALLY_CONFIRMED_NOT_DELIVERED",
          errorMessage: delivered
            ? "You verified that this update was delivered in Discord."
            : "You verified that this update was not delivered. It can now be retried.",
          uncertainDelivery: false,
        },
      });
      return { id: update.id, status: delivered ? "SENT" : "FAILED" };
    });
  }
}
