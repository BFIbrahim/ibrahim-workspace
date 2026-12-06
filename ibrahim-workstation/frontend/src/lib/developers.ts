import "server-only";
import { cookies } from "next/headers";

export interface DeveloperListItem {
  id: string;
  name: string;
  email: string | null;
  isActive: boolean;
  archivedAt: string | null;
  updatedAt: string;
  _count: { assignments: number; tasks: number };
}

export interface Developer {
  id: string;
  name: string;
  email: string | null;
  contactInformation: string | null;
  internalNotes: string | null;
  isActive: boolean;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  createdBy: { name: string };
  assignments: Array<{
    id: string;
    project: { id: string; name: string; status: string };
  }>;
}

export interface DeveloperTask {
  id: string;
  title: string;
  status: string;
  updatedAt: string;
  dailyWorkLog: { workDate: string };
  project: { id: string; name: string } | null;
}

export interface DeveloperDetail {
  developer: Developer;
  taskCounts: Record<string, number>;
  recentTasks: DeveloperTask[];
}

export interface AssignmentHistoryItem {
  id: string;
  kind: string;
  occurredAt: string;
  actor: { name: string };
  assignment: { id: string; project: { id: string; name: string } };
}

export interface ProjectAssignmentData {
  archived: boolean;
  active: Array<{ id: string; developer: { id: string; name: string; email: string | null } }>;
  history: { items: Array<{
    id: string;
    kind: string;
    occurredAt: string;
    actor: { name: string };
    assignment: { developer: { id: string; name: string } };
  }>; total: number; page: number; pageSize: number };
}

export interface DeveloperListData {
  items: DeveloperListItem[];
  total: number;
  page: number;
  pageSize: number;
}

export type DeveloperDataResult<T> =
  | { kind: "ok"; data: T }
  | { kind: "unauthenticated" }
  | { kind: "forbidden" }
  | { kind: "not-found" }
  | { kind: "unavailable" };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isStringOrNull(value: unknown): value is string | null {
  return typeof value === "string" || value === null;
}

function isDeveloperListItem(value: unknown): value is DeveloperListItem {
  return isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    isStringOrNull(value.email) &&
    typeof value.isActive === "boolean" &&
    isStringOrNull(value.archivedAt) &&
    typeof value.updatedAt === "string" &&
    isRecord(value._count) &&
    typeof value._count.assignments === "number" &&
    typeof value._count.tasks === "number";
}

function isDeveloper(value: unknown): value is Developer {
  return isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    isStringOrNull(value.email) &&
    isStringOrNull(value.contactInformation) &&
    isStringOrNull(value.internalNotes) &&
    typeof value.isActive === "boolean" &&
    isStringOrNull(value.archivedAt) &&
    typeof value.createdAt === "string" &&
    typeof value.updatedAt === "string" &&
    isRecord(value.createdBy) &&
    typeof value.createdBy.name === "string" &&
    Array.isArray(value.assignments) &&
    value.assignments.every(assignment =>
      isRecord(assignment) &&
      typeof assignment.id === "string" &&
      isRecord(assignment.project) &&
      typeof assignment.project.id === "string" &&
      typeof assignment.project.name === "string" &&
      typeof assignment.project.status === "string");
}

function isTask(value: unknown): value is DeveloperTask {
  return isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.title === "string" &&
    typeof value.status === "string" &&
    typeof value.updatedAt === "string" &&
    isRecord(value.dailyWorkLog) &&
    typeof value.dailyWorkLog.workDate === "string" &&
    (value.project === null || isRecord(value.project) &&
      typeof value.project.id === "string" &&
      typeof value.project.name === "string");
}

function isDeveloperDetail(value: unknown): value is DeveloperDetail {
  return isRecord(value) &&
    isDeveloper(value.developer) &&
    isRecord(value.taskCounts) &&
    Object.values(value.taskCounts).every(count => typeof count === "number") &&
    Array.isArray(value.recentTasks) &&
    value.recentTasks.every(isTask);
}

function isDeveloperList(value: unknown): value is DeveloperListData {
  return isRecord(value) &&
    Array.isArray(value.items) &&
    value.items.every(isDeveloperListItem) &&
    typeof value.total === "number" &&
    typeof value.page === "number" &&
    typeof value.pageSize === "number";
}

function isAssignmentHistory(value: unknown): value is { items: AssignmentHistoryItem[]; total: number; page: number; pageSize: number } {
  return isRecord(value) &&
    Array.isArray(value.items) &&
    value.items.every(item =>
      isRecord(item) &&
      typeof item.id === "string" &&
      typeof item.kind === "string" &&
      typeof item.occurredAt === "string" &&
      isRecord(item.actor) &&
      typeof item.actor.name === "string" &&
      isRecord(item.assignment) &&
      typeof item.assignment.id === "string" &&
      isRecord(item.assignment.project) &&
      typeof item.assignment.project.id === "string" &&
      typeof item.assignment.project.name === "string") &&
    typeof value.total === "number" &&
    typeof value.page === "number" &&
    typeof value.pageSize === "number";
}

function isProjectAssignmentHistory(value: unknown): value is ProjectAssignmentData["history"] {
  return isRecord(value) &&
    Array.isArray(value.items) &&
    value.items.every(item =>
      isRecord(item) &&
      typeof item.id === "string" &&
      typeof item.kind === "string" &&
      typeof item.occurredAt === "string" &&
      isRecord(item.actor) &&
      typeof item.actor.name === "string" &&
      isRecord(item.assignment) &&
      isRecord(item.assignment.developer) &&
      typeof item.assignment.developer.id === "string" &&
      typeof item.assignment.developer.name === "string") &&
    typeof value.total === "number" &&
    typeof value.page === "number" &&
    typeof value.pageSize === "number";
}

function isProjectAssignments(value: unknown): value is ProjectAssignmentData {
  return isRecord(value) &&
    typeof value.archived === "boolean" &&
    Array.isArray(value.active) &&
    value.active.every(item =>
      isRecord(item) &&
      typeof item.id === "string" &&
      isRecord(item.developer) &&
      typeof item.developer.id === "string" &&
      typeof item.developer.name === "string" &&
      isStringOrNull(item.developer.email)) &&
    isProjectAssignmentHistory(value.history);
}

async function requestData<T>(
  path: string,
  validate: (value: unknown) => value is T,
): Promise<DeveloperDataResult<T>> {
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

export function getDevelopers(query: string) {
  return requestData(`developers${query ? `?${query}` : ""}`, isDeveloperList);
}

export function getDeveloper(id: string) {
  return requestData(`developers/${encodeURIComponent(id)}`, isDeveloperDetail);
}

export function getDeveloperHistory(id: string, page: number) {
  return requestData(
    `developers/${encodeURIComponent(id)}/assignment-history?page=${page}&pageSize=20`,
    isAssignmentHistory,
  );
}

export function getProjectAssignments(projectId: string, page: number) {
  return requestData(
    `projects/${encodeURIComponent(projectId)}/assignments?page=${page}&pageSize=20`,
    isProjectAssignments,
  );
}
