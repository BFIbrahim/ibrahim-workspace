import { Injectable, NotFoundException } from "@nestjs/common";
import type { AuthUser } from "../auth/auth.types.js";
import { WORKSPACE_TIME_ZONE, formatWorkspaceDate } from "../lib/workspace-date.js";
import { ReportsRepository } from "../repositories/reports.repository.js";
import { SettingsService } from "../settings/settings.service.js";

const taskStatuses = ["NOT_STARTED", "IN_PROGRESS", "COMPLETED", "BLOCKED"] as const;
export interface ReportMonthRange {
  dateStart: Date;
  dateEnd: Date;
  instantStart: Date;
  instantEnd: Date;
}

function workspaceOffsetAt(utcTimestamp: number, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(utcTimestamp));
  const value = (type: Intl.DateTimeFormatPartTypes) => parts.find(part => part.type === type)?.value;
  const year = value("year");
  const month = value("month");
  const day = value("day");
  const hour = value("hour");
  const minute = value("minute");
  const second = value("second");
  if (!year || !month || !day || !hour || !minute || !second) {
    throw new Error("Could not determine the workspace time-zone offset.");
  }
  return Date.UTC(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute), Number(second)) - utcTimestamp;
}

function workspaceMidnightUtc(calendarDate: number, timeZone: string) {
  let timestamp = calendarDate;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const adjusted = calendarDate - workspaceOffsetAt(timestamp, timeZone);
    if (adjusted === timestamp) break;
    timestamp = adjusted;
  }
  return new Date(timestamp);
}

export function getReportMonthRange(month: string, timeZone = WORKSPACE_TIME_ZONE): ReportMonthRange {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(month);
  if (!match) throw new Error("A valid report month is required.");
  const year = Number(match[1]);
  const monthNumber = Number(match[2]);
  const dateStart = new Date(Date.UTC(year, monthNumber - 1, 1));
  const dateEnd = new Date(Date.UTC(year, monthNumber, 1));
  return {
    dateStart,
    dateEnd,
    instantStart: workspaceMidnightUtc(dateStart.getTime(), timeZone),
    instantEnd: workspaceMidnightUtc(dateEnd.getTime(), timeZone),
  };
}

function summarizeWork(logs: Awaited<ReturnType<ReportsRepository["myWork"]>>) {
  const taskCounts = {
    total: 0,
    notStarted: 0,
    inProgress: 0,
    completed: 0,
    blocked: 0,
  };
  for (const log of logs) {
    for (const task of log.tasks) {
      taskCounts.total += 1;
      if (task.status === "NOT_STARTED") taskCounts.notStarted += 1;
      else if (task.status === "IN_PROGRESS") taskCounts.inProgress += 1;
      else if (task.status === "COMPLETED") taskCounts.completed += 1;
      else if (task.status === "BLOCKED") taskCounts.blocked += 1;
    }
  }
  return {
    daysLogged: logs.length,
    daysEnded: logs.filter(log => log.status === "ENDED").length,
    taskCounts,
  };
}

@Injectable()
export class ReportsService {
  constructor(
    private readonly repository: ReportsRepository,
    private readonly settings: SettingsService,
  ) {}

  options() {
    return this.repository.options();
  }

  async monthlySummary(user: AuthUser, month: string) {
    const timeZone = await this.settings.workspaceTimeZone();
    const result = await this.repository.monthlySummary(
      user.id,
      getReportMonthRange(month, timeZone),
      user.role !== "MEMBER",
    );
    return { month, work: summarizeWork(result.logs), workspace: result.workspace };
  }

  async myWork(user: AuthUser, month: string) {
    const timeZone = await this.settings.workspaceTimeZone();
    const logs = await this.repository.myWork(user.id, getReportMonthRange(month, timeZone));
    return {
      month,
      summary: summarizeWork(logs),
      logs: logs.map(log => {
        const { projects, carriedTasks, tasks, ...details } = log;
        return {
          ...details,
          projects: projects.map(entry => entry.project),
          tasks: [
            ...tasks.map(task => ({ ...task, carriedFrom: null })),
            ...carriedTasks.map(entry => ({
              ...entry.task,
              carriedFrom: formatWorkspaceDate(entry.fromLog.workDate),
            })),
          ],
        };
      }),
    };
  }

  async developerPerformance(developerId: string, month: string) {
    const timeZone = await this.settings.workspaceTimeZone();
    const report = await this.repository.developerPerformance(developerId, getReportMonthRange(month, timeZone));
    if (!report) throw new NotFoundException("Developer not found.");
    return { month, ...report };
  }

  async projectReport(projectId: string, month: string) {
    const timeZone = await this.settings.workspaceTimeZone();
    const project = await this.repository.projectReport(projectId, getReportMonthRange(month, timeZone));
    if (!project) throw new NotFoundException("Project not found.");
    const { assignments, updates, ...details } = project;
    return {
      month,
      project: details,
      currentDevelopers: assignments.map(assignment => assignment.developer),
      updates,
    };
  }

  static readonly taskStatuses = taskStatuses;
}
