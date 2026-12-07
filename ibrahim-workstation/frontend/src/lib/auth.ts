import "server-only";
import { cookies } from "next/headers";

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: "ADMIN" | "MANAGER" | "MEMBER";
}

export interface TodayWorkSummary {
  status: "OPEN" | "ENDED";
  workPlan: string | null;
  startedAt: string;
  endedAt: string | null;
  tasks: { total: number; pending: number; active: number; completed: number; blocked: number };
}

interface ProjectUpdateSummary {
  id: string;
  kind: string;
  note: string | null;
  previousStatus: string | null;
  newStatus: string | null;
  previousProgress: number | null;
  newProgress: number | null;
  createdAt: string;
  project: { name: string };
  actor: { name: string };
}

interface EvaluationSummary {
  id: string;
  evaluationDate: string;
  overallObservation: string;
  developer: { name: string };
}

export type DashboardOverview =
  | { scope: "personal"; today: TodayWorkSummary | null; timeZone: string }
  | {
      scope: "workspace";
      timeZone: string;
      metrics: {
        totalProjects: number;
        activeProjects: number;
        completedProjects: number;
        activeDevelopers: number;
        pendingTasks: number;
        activeTasks: number;
        pendingClientResponses: number;
      };
      today: TodayWorkSummary | null;
      recentProjectUpdates: ProjectUpdateSummary[];
      recentEvaluations: EvaluationSummary[];
    };

export type CurrentUserResult =
  | { kind: "authenticated"; user: SessionUser }
  | { kind: "unauthenticated" }
  | { kind: "unavailable" };

export type DashboardResult =
  | { kind: "ok"; overview: DashboardOverview }
  | { kind: "unauthenticated" }
  | { kind: "forbidden" }
  | { kind: "unavailable" };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isSessionUser(value: unknown): value is SessionUser {
  return isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    typeof value.email === "string" &&
    (value.role === "ADMIN" || value.role === "MANAGER" || value.role === "MEMBER");
}

function isTodaySummary(value: unknown): value is TodayWorkSummary {
  if (!isRecord(value) || !isRecord(value.tasks)) return false;
  const tasks = value.tasks;
  return (value.status === "OPEN" || value.status === "ENDED") &&
    (typeof value.workPlan === "string" || value.workPlan === null) &&
    typeof value.startedAt === "string" &&
    (typeof value.endedAt === "string" || value.endedAt === null) &&
    ["total", "pending", "active", "completed", "blocked"].every(key => typeof tasks[key] === "number");
}

function isProjectUpdate(value: unknown): value is ProjectUpdateSummary {
  return isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.kind === "string" &&
    (typeof value.note === "string" || value.note === null) &&
    (typeof value.previousStatus === "string" || value.previousStatus === null) &&
    (typeof value.newStatus === "string" || value.newStatus === null) &&
    (typeof value.previousProgress === "number" || value.previousProgress === null) &&
    (typeof value.newProgress === "number" || value.newProgress === null) &&
    typeof value.createdAt === "string" &&
    isRecord(value.project) && typeof value.project.name === "string" &&
    isRecord(value.actor) && typeof value.actor.name === "string";
}

function isEvaluation(value: unknown): value is EvaluationSummary {
  return isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.evaluationDate === "string" &&
    typeof value.overallObservation === "string" &&
    isRecord(value.developer) && typeof value.developer.name === "string";
}

function isDashboardOverview(value: unknown): value is DashboardOverview {
  if (!isRecord(value) || typeof value.timeZone !== "string" ||
      !(value.today === null || isTodaySummary(value.today))) return false;
  if (value.scope === "personal") return true;
  if (value.scope !== "workspace" || !isRecord(value.metrics)) return false;
  const metrics = value.metrics;
  const metricNames = [
    "totalProjects",
    "activeProjects",
    "completedProjects",
    "activeDevelopers",
    "pendingTasks",
    "activeTasks",
    "pendingClientResponses",
  ];
  return metricNames.every(name => typeof metrics[name] === "number") &&
    Array.isArray(value.recentProjectUpdates) &&
    value.recentProjectUpdates.every(isProjectUpdate) &&
    Array.isArray(value.recentEvaluations) &&
    value.recentEvaluations.every(isEvaluation);
}

async function getApiResponse(path: string) {
  const sessionCookie = (await cookies()).get("iw.sid");
  const headers = sessionCookie ? { cookie: `${sessionCookie.name}=${sessionCookie.value}` } : undefined;
  const baseUrl = (process.env.API_BASE_URL ?? "http://localhost:4000/api").replace(/\/$/, "");
  return fetch(`${baseUrl}/${path}`, {
    headers,
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
}

export async function getCurrentUser(): Promise<CurrentUserResult> {
  try {
    const response = await getApiResponse("auth/me");
    if (response.status === 401) return { kind: "unauthenticated" };
    if (!response.ok) return { kind: "unavailable" };
    const data: unknown = await response.json();
    if (!isRecord(data) || !isSessionUser(data.user)) return { kind: "unavailable" };
    return { kind: "authenticated", user: data.user };
  } catch {
    return { kind: "unavailable" };
  }
}

export async function getDashboardOverview(): Promise<DashboardResult> {
  try {
    const response = await getApiResponse("dashboard/overview");
    if (response.status === 401) return { kind: "unauthenticated" };
    if (response.status === 403) return { kind: "forbidden" };
    if (!response.ok) return { kind: "unavailable" };
    const data: unknown = await response.json();
    if (!isDashboardOverview(data)) return { kind: "unavailable" };
    return { kind: "ok", overview: data };
  } catch {
    return { kind: "unavailable" };
  }
}
