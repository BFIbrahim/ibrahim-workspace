import { BadRequestException, ConflictException, Injectable } from "@nestjs/common";
import type { AuthUser } from "../auth/auth.types.js";
import { discordWebhookEnvironmentKey } from "../lib/env.js";
import { formatWorkspaceDate, getWorkspaceWorkDate } from "../lib/workspace-date.js";
import { DiscordUpdatesRepository } from "../repositories/discord-updates.repository.js";
import { SettingsService } from "../settings/settings.service.js";
import type { DiscordReconcileOutcome, DiscordUpdateKind } from "../validators/discord-updates.schemas.js";
import { DiscordWebhookClient } from "./discord-webhook.client.js";

const taskStatusLabel: Record<string, string> = {
  NOT_STARTED: "To do",
  IN_PROGRESS: "In progress",
  COMPLETED: "Done",
  BLOCKED: "Blocked",
};

function longDate(value: Date) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).formatToParts(value);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find(entry => entry.type === type)?.value;
  const day = part("day");
  const month = part("month");
  const year = part("year");
  if (!day || !month || !year) throw new Error("Could not format the Discord update date.");
  return `${day} ${month}, ${year}`;
}

function buildMessage(
  log: NonNullable<Awaited<ReturnType<DiscordUpdatesRepository["findDay"]>>>,
  kind: DiscordUpdateKind,
) {
  const projectNames = [...new Set(log.projects.map(entry => entry.project.name))];
  const assignedProjects = projectNames.length > 0 ? projectNames.join(", ") : "None";
  const date = longDate(log.workDate);
  const startTasks = log.tasks.length > 0
    ? log.tasks.map(task => `- [${taskStatusLabel[task.status] ?? task.status}] ${task.title}`).join("\n")
    : "- No TODO items saved.";
  const completedTasks = log.tasks.filter(task => task.status === "COMPLETED");
  const openTasks = log.tasks.filter(task => task.status !== "COMPLETED");
  const completedList = completedTasks.length > 0
    ? completedTasks.map(task => `- ${task.title}`).join("\n")
    : "- None";
  const openList = openTasks.length > 0
    ? openTasks.map(task => `- [${taskStatusLabel[task.status] ?? task.status}] ${task.title}`).join("\n")
    : "- None";
  if (kind === "START_OF_DAY") {
    return [
      "Daily Work Plan start:",
      "<=============================>",
      `Date: ${date}`,
      `Assigned Projects: ${assignedProjects}`,
      "Today's TODOs:",
      startTasks,
    ].join("\n");
  }
  return [
    "Daily Work Plan end:",
    "<=============================>",
    `Date: ${date}`,
    `Assigned Projects: ${assignedProjects}`,
    "Completed TODOs:",
    completedList,
    "Open TODOs:",
    openList,
    "End-of-day note:",
    log.developerUpdates?.trim() || "Not provided.",
    "Tomorrow plan:",
    log.tomorrowPlan?.trim() || "Not provided.",
  ].join("\n");
}

@Injectable()
export class DiscordUpdatesService {
  constructor(
    private readonly repository: DiscordUpdatesRepository,
    private readonly webhook: DiscordWebhookClient,
    private readonly settings: SettingsService,
  ) {}

  async getDay(user: AuthUser, workDate: Date) {
    const timeZone = await this.settings.workspaceTimeZone();
    const today = getWorkspaceWorkDate(new Date(), timeZone);
    if (workDate > today) throw new BadRequestException("Future daily work updates are not available.");
    const log = await this.repository.findDay(user.id, workDate);
    if (!log) {
      return {
        date: formatWorkspaceDate(workDate),
        today: formatWorkspaceDate(today),
        webhookConfigured: this.webhook.isConfiguredFor(user.id),
        webhookConfigKey: discordWebhookEnvironmentKey(user.id),
        log: null,
        previews: { START_OF_DAY: null, END_OF_DAY: null },
        updates: [],
      };
    }
    return {
      date: formatWorkspaceDate(workDate),
      today: formatWorkspaceDate(today),
      webhookConfigured: this.webhook.isConfiguredFor(user.id),
      webhookConfigKey: discordWebhookEnvironmentKey(user.id),
      log: {
        id: log.id,
        status: log.status,
      },
      previews: {
        START_OF_DAY: buildMessage(log, "START_OF_DAY"),
        END_OF_DAY: buildMessage(log, "END_OF_DAY"),
      },
      updates: log.discordUpdates.map(update => ({
        ...update,
        canReconcile: update.uncertainDelivery ||
          (update.status === "PENDING" &&
            Date.now() - (update.lastAttemptAt ?? update.updatedAt).getTime() >= 30_000),
      })),
    };
  }

  async send(user: AuthUser, workDate: Date, kind: DiscordUpdateKind, content: string) {
    if (!this.webhook.isConfiguredFor(user.id)) {
      throw new ConflictException("Configure this user's Discord webhook in the backend environment before sending.");
    }
    const claimed = await this.repository.claimAttempt(user.id, workDate, kind, content);
    const result = await this.webhook.deliver(user.id, content);
    const completed = await this.repository.completeAttempt(
      claimed.attemptId,
      result.delivered
        ? { httpStatus: result.httpStatus }
        : {
            httpStatus: result.httpStatus,
            errorCode: result.errorCode,
            errorMessage: result.errorMessage,
            uncertain: result.uncertain,
          },
    );
    return {
      delivered: result.delivered,
      uncertain: !result.delivered && result.uncertain,
      message: result.delivered
        ? "Discord confirmed delivery."
        : result.errorMessage,
      updateId: completed.id,
      status: completed.status,
    };
  }

  async reconcile(user: AuthUser, updateId: string, outcome: DiscordReconcileOutcome) {
    const result = await this.repository.reconcile(user.id, updateId, outcome);
    if (outcome === "VERIFIED_DELIVERED") {
      return { ...result, message: "The update is marked delivered based on your confirmation." };
    }
    return { ...result, message: "The update is marked undelivered and is available to retry." };
  }
}
