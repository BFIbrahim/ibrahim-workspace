import "server-only";
import { cookies } from "next/headers";

export type DailyTaskStatus = "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED" | "BLOCKED";
export type DailyTaskPriority = "LOW" | "MEDIUM" | "HIGH" | "URGENT";

export interface DailyTask {
  id: string;
  title: string;
  description: string | null;
  status: DailyTaskStatus;
  priority: DailyTaskPriority;
  progressNotes: string | null;
  blockedReason: string | null;
  dueDate: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  carriedFrom: string | null;
}

export interface CarryForwardCandidate extends Omit<DailyTask, "carriedFrom"> {
  sourceLogId: string;
  sourceWorkDate: string;
  originalWorkDate: string;
}

export interface DailyWorkLog {
  id: string;
  workDate: string;
  timeZone: string;
  status: "OPEN" | "ENDED";
  workPlan: string | null;
  pendingClientMessages: string | null;
  followUpTasks: string | null;
  importantNotes: string | null;
  problemsFaced: string | null;
  clientCommunicationSummary: string | null;
  developerUpdates: string | null;
  tomorrowPlan: string | null;
  startedAt: string;
  endedAt: string | null;
  updatedAt: string;
  tasks: DailyTask[];
}

export interface DailyWorkData {
  workDate: string;
  today: string;
  timeZone: string;
  log: DailyWorkLog | null;
  carryForwardCandidates: CarryForwardCandidate[];
}

export type DailyWorkResult =
  | { kind: "ok"; data: DailyWorkData }
  | { kind: "unauthenticated" }
  | { kind: "forbidden" }
  | { kind: "unavailable" };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isStringOrNull(value: unknown): value is string | null {
  return typeof value === "string" || value === null;
}

function isTask(value: unknown): value is DailyTask {
  return isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.title === "string" &&
    isStringOrNull(value.description) &&
    ["NOT_STARTED", "IN_PROGRESS", "COMPLETED", "BLOCKED"].includes(String(value.status)) &&
    ["LOW", "MEDIUM", "HIGH", "URGENT"].includes(String(value.priority)) &&
    isStringOrNull(value.progressNotes) &&
    isStringOrNull(value.blockedReason) &&
    isStringOrNull(value.dueDate) &&
    isStringOrNull(value.completedAt) &&
    typeof value.createdAt === "string" &&
    typeof value.updatedAt === "string" &&
    isStringOrNull(value.carriedFrom);
}

function isCarryForwardCandidate(value: unknown): value is CarryForwardCandidate {
  return isRecord(value) &&
    isTask({ ...value, carriedFrom: null }) &&
    typeof value.sourceLogId === "string" &&
    typeof value.sourceWorkDate === "string" &&
    typeof value.originalWorkDate === "string";
}

function isLog(value: unknown): value is DailyWorkLog {
  return isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.workDate === "string" &&
    typeof value.timeZone === "string" &&
    ["OPEN", "ENDED"].includes(String(value.status)) &&
    isStringOrNull(value.workPlan) &&
    isStringOrNull(value.pendingClientMessages) &&
    isStringOrNull(value.followUpTasks) &&
    isStringOrNull(value.importantNotes) &&
    isStringOrNull(value.problemsFaced) &&
    isStringOrNull(value.clientCommunicationSummary) &&
    isStringOrNull(value.developerUpdates) &&
    isStringOrNull(value.tomorrowPlan) &&
    typeof value.startedAt === "string" &&
    isStringOrNull(value.endedAt) &&
    typeof value.updatedAt === "string" &&
    Array.isArray(value.tasks) &&
    value.tasks.every(isTask);
}

function isDailyWorkData(value: unknown): value is DailyWorkData {
  return isRecord(value) &&
    typeof value.workDate === "string" &&
    typeof value.today === "string" &&
    typeof value.timeZone === "string" &&
    (value.log === null || isLog(value.log)) &&
    Array.isArray(value.carryForwardCandidates) &&
    value.carryForwardCandidates.every(isCarryForwardCandidate);
}

async function requestDailyWork(date?: string): Promise<DailyWorkResult> {
  try {
    const cookie = (await cookies()).get("iw.sid");
    const baseUrl = (process.env.API_BASE_URL ?? "http://localhost:4000/api").replace(/\/$/, "");
    const query = date ? `?date=${encodeURIComponent(date)}` : "";
    const response = await fetch(`${baseUrl}/daily-work${query}`, {
      headers: cookie ? { cookie: `${cookie.name}=${cookie.value}` } : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (response.status === 401) return { kind: "unauthenticated" };
    if (response.status === 403) return { kind: "forbidden" };
    if (!response.ok) return { kind: "unavailable" };
    const data: unknown = await response.json();
    return isDailyWorkData(data) ? { kind: "ok", data } : { kind: "unavailable" };
  } catch {
    return { kind: "unavailable" };
  }
}

export function getDailyWork(date?: string) {
  return requestDailyWork(date);
}
