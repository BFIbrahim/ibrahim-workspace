import "server-only";
import { cookies } from "next/headers";

export interface PerformanceDeveloper {
  id: string;
  name: string;
}

export interface PerformanceProject {
  id: string;
  name: string;
}

export interface PerformanceOptionDeveloper extends PerformanceDeveloper {
  generalEvidence: boolean;
  projects: PerformanceProject[];
}

export interface PerformanceItem {
  id: string;
  evaluationDate: string;
  goodPoints: string | null;
  improvementAreas: string | null;
  workQuality: string | null;
  communicationQuality: string | null;
  taskCompletion: string | null;
  overallObservation: string;
  rating: number | null;
  createdAt: string;
  updatedAt: string;
  developer: PerformanceDeveloper;
  project: PerformanceProject | null;
  evaluator: PerformanceDeveloper;
  _count: { revisions: number };
}

export interface PerformanceList {
  items: PerformanceItem[];
  total: number;
  page: number;
  pageSize: number;
  developers: PerformanceDeveloper[];
}

export interface PerformanceOptions {
  evaluationDate: string;
  developers: PerformanceOptionDeveloper[];
}

export interface PerformanceRevision {
  id: string;
  revisionNumber: number;
  snapshot: Record<string, unknown>;
  createdAt: string;
  changedBy: PerformanceDeveloper;
}

export type PerformanceDataResult<T> =
  | { kind: "ok"; data: T }
  | { kind: "unauthenticated" }
  | { kind: "forbidden" }
  | { kind: "unavailable" };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isDeveloper(value: unknown): value is PerformanceDeveloper {
  return isRecord(value) && typeof value.id === "string" && typeof value.name === "string";
}

function isProject(value: unknown): value is PerformanceProject {
  return isRecord(value) && typeof value.id === "string" && typeof value.name === "string";
}

function isOptionDeveloper(value: unknown): value is PerformanceOptionDeveloper {
  return isDeveloper(value) &&
    isRecord(value) &&
    typeof value.generalEvidence === "boolean" &&
    Array.isArray(value.projects) &&
    value.projects.every(isProject);
}

function isItem(value: unknown): value is PerformanceItem {
  return isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.evaluationDate === "string" &&
    (typeof value.goodPoints === "string" || value.goodPoints === null) &&
    (typeof value.improvementAreas === "string" || value.improvementAreas === null) &&
    (typeof value.workQuality === "string" || value.workQuality === null) &&
    (typeof value.communicationQuality === "string" || value.communicationQuality === null) &&
    (typeof value.taskCompletion === "string" || value.taskCompletion === null) &&
    typeof value.overallObservation === "string" &&
    (typeof value.rating === "number" || value.rating === null) &&
    typeof value.createdAt === "string" &&
    typeof value.updatedAt === "string" &&
    isDeveloper(value.developer) &&
    (value.project === null || isProject(value.project)) &&
    isDeveloper(value.evaluator) &&
    isRecord(value._count) &&
    typeof value._count.revisions === "number";
}

function isList(value: unknown): value is PerformanceList {
  return isRecord(value) &&
    Array.isArray(value.items) &&
    value.items.every(isItem) &&
    typeof value.total === "number" &&
    typeof value.page === "number" &&
    typeof value.pageSize === "number" &&
    Array.isArray(value.developers) &&
    value.developers.every(isDeveloper);
}

function isOptions(value: unknown): value is PerformanceOptions {
  return isRecord(value) &&
    typeof value.evaluationDate === "string" &&
    Array.isArray(value.developers) &&
    value.developers.every(isOptionDeveloper);
}

async function requestData<T>(
  path: string,
  validate: (value: unknown) => value is T,
): Promise<PerformanceDataResult<T>> {
  try {
    const cookie = (await cookies()).get("iw.sid");
    const baseUrl = (process.env.API_BASE_URL ?? "http://localhost:4000/api").replace(/\/$/, "");
    const response = await fetch(`${baseUrl}/${path}`, {
      headers: cookie ? { cookie: `${cookie.name}=${cookie.value}` } : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (response.status === 401) return { kind: "unauthenticated" };
    if (response.status === 403) return { kind: "forbidden" };
    if (!response.ok) return { kind: "unavailable" };
    const data: unknown = await response.json();
    return validate(data) ? { kind: "ok", data } : { kind: "unavailable" };
  } catch {
    return { kind: "unavailable" };
  }
}

export function getPerformanceList(month: string, developerId: string, page: number) {
  const query = new URLSearchParams({ month, page: String(page), pageSize: "20" });
  if (developerId) query.set("developerId", developerId);
  return requestData(`performance?${query}`, isList);
}

export function getPerformanceOptions(date: string) {
  return requestData(`performance/options?date=${encodeURIComponent(date)}`, isOptions);
}
