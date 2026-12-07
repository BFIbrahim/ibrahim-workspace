import "server-only";
import { cookies } from "next/headers";

export interface Project {
  id: string;
  name: string;
  clientName: string;
  websiteUrl: string | null;
  description: string | null;
  status: string;
  priority: string;
  startDate: string | null;
  deadline: string | null;
  progress: number;
  lastUpdateAt: string;
  nextAction: string | null;
  clientStatus: string;
  internalNotes: string | null;
  excludeFromDeveloperFeedback: boolean;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  createdBy: { name: string };
}

export interface ProjectListItem {
  id: string;
  name: string;
  clientName: string;
  status: string;
  priority: string;
  progress: number;
  deadline: string | null;
  clientStatus: string;
  lastUpdateAt: string;
  updatedAt: string;
}

export interface ProjectUpdate {
  id: string;
  kind: string;
  note: string | null;
  previousStatus: string | null;
  newStatus: string | null;
  previousProgress: number | null;
  newProgress: number | null;
  changes: unknown;
  createdAt: string;
  actor: { name: string };
}

export interface ProjectListData {
  items: ProjectListItem[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ProjectDetailData {
  project: Project;
  history: { items: ProjectUpdate[]; total: number; page: number; pageSize: number };
}

export type ProjectDataResult<T> =
  | { kind: "ok"; data: T }
  | { kind: "unauthenticated" }
  | { kind: "forbidden" }
  | { kind: "not-found" }
  | { kind: "unavailable" };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isTextOrNull(value: unknown): value is string | null {
  return typeof value === "string" || value === null;
}

function isProjectListItem(value: unknown): value is ProjectListItem {
  return isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    typeof value.clientName === "string" &&
    typeof value.status === "string" &&
    typeof value.priority === "string" &&
    typeof value.progress === "number" &&
    isTextOrNull(value.deadline) &&
    typeof value.clientStatus === "string" &&
    typeof value.lastUpdateAt === "string" &&
    typeof value.updatedAt === "string";
}

function isProject(value: unknown): value is Project {
  return isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    typeof value.clientName === "string" &&
    isTextOrNull(value.websiteUrl) &&
    isTextOrNull(value.description) &&
    typeof value.status === "string" &&
    typeof value.priority === "string" &&
    isTextOrNull(value.startDate) &&
    isTextOrNull(value.deadline) &&
    typeof value.progress === "number" &&
    typeof value.lastUpdateAt === "string" &&
    isTextOrNull(value.nextAction) &&
    typeof value.clientStatus === "string" &&
    isTextOrNull(value.internalNotes) &&
    typeof value.excludeFromDeveloperFeedback === "boolean" &&
    isTextOrNull(value.archivedAt) &&
    typeof value.createdAt === "string" &&
    typeof value.updatedAt === "string" &&
    isRecord(value.createdBy) &&
    typeof value.createdBy.name === "string";
}

function isProjectUpdate(value: unknown): value is ProjectUpdate {
  return isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.kind === "string" &&
    isTextOrNull(value.note) &&
    isTextOrNull(value.previousStatus) &&
    isTextOrNull(value.newStatus) &&
    (typeof value.previousProgress === "number" || value.previousProgress === null) &&
    (typeof value.newProgress === "number" || value.newProgress === null) &&
    "changes" in value &&
    typeof value.createdAt === "string" &&
    isRecord(value.actor) &&
    typeof value.actor.name === "string";
}

function isProjectList(value: unknown): value is ProjectListData {
  return isRecord(value) &&
    Array.isArray(value.items) &&
    value.items.every(isProjectListItem) &&
    typeof value.total === "number" &&
    typeof value.page === "number" &&
    typeof value.pageSize === "number";
}

function isProjectDetail(value: unknown): value is ProjectDetailData {
  return isRecord(value) &&
    isProject(value.project) &&
    isRecord(value.history) &&
    Array.isArray(value.history.items) &&
    value.history.items.every(isProjectUpdate) &&
    typeof value.history.total === "number" &&
    typeof value.history.page === "number" &&
    typeof value.history.pageSize === "number";
}

async function requestProjectData<T>(
  path: string,
  validate: (value: unknown) => value is T,
): Promise<ProjectDataResult<T>> {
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
    if (response.status === 404) return { kind: "not-found" };
    if (!response.ok) return { kind: "unavailable" };
    const data: unknown = await response.json();
    return validate(data) ? { kind: "ok", data } : { kind: "unavailable" };
  } catch {
    return { kind: "unavailable" };
  }
}

export function getProjects(query: string) {
  return requestProjectData(`projects${query ? `?${query}` : ""}`, isProjectList);
}

export function getProject(id: string, historyPage: number) {
  return requestProjectData(`projects/${encodeURIComponent(id)}?page=${historyPage}&pageSize=20`, isProjectDetail);
}
