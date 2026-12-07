export interface ReportDeveloperOption {
  id: string;
  name: string;
  isActive: boolean;
  archivedAt: string | null;
}

export interface ReportProjectOption {
  id: string;
  name: string;
  status: string;
  archivedAt: string | null;
}

export interface ReportsOptions {
  developers: ReportDeveloperOption[];
  projects: ReportProjectOption[];
}

export interface WorkTaskReport {
  id: string;
  title: string;
  description: string | null;
  status: "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED" | "BLOCKED";
  priority: string;
  progressNotes: string | null;
  blockedReason: string | null;
  dueDate: string | null;
  completedAt: string | null;
  createdAt: string;
  project: { id: string; name: string } | null;
  carriedFrom: string | null;
}

export interface WorkLogReport {
  id: string;
  workDate: string;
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
  projects: Array<{ id: string; name: string }>;
  tasks: WorkTaskReport[];
}

export interface WorkReportSummary {
  daysLogged: number;
  daysEnded: number;
  taskCounts: {
    total: number;
    notStarted: number;
    inProgress: number;
    completed: number;
    blocked: number;
  };
}

export interface MonthlySummaryReport {
  month: string;
  work: WorkReportSummary;
  workspace: {
    activeProjects: number;
    projectUpdates: number;
    evaluations: number;
  } | null;
}

export interface MyWorkReport {
  month: string;
  summary: WorkReportSummary;
  logs: WorkLogReport[];
}

export interface DeveloperPerformanceReport {
  month: string;
  developer: ReportDeveloperOption;
  total: number;
  evaluations: Array<{
    id: string;
    evaluationDate: string;
    goodPoints: string | null;
    improvementAreas: string | null;
    workQuality: string | null;
    communicationQuality: string | null;
    taskCompletion: string | null;
    overallObservation: string;
    rating: number | null;
    project: { id: string; name: string } | null;
    evaluator: { name: string };
  }>;
}

export interface ProjectReport {
  month: string;
  project: {
    id: string;
    name: string;
    clientName: string;
    status: string;
    priority: string;
    progress: number;
    startDate: string | null;
    deadline: string | null;
    clientStatus: string;
    excludeFromDeveloperFeedback: boolean;
    archivedAt: string | null;
  };
  currentDevelopers: Array<{ id: string; name: string }>;
  updates: Array<{
    id: string;
    kind: string;
    note: string | null;
    previousStatus: string | null;
    newStatus: string | null;
    previousProgress: number | null;
    newProgress: number | null;
    createdAt: string;
    actor: { name: string };
  }>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isTextOrNull(value: unknown): value is string | null {
  return typeof value === "string" || value === null;
}

function isNamedEntity(value: unknown): value is { id: string; name: string } {
  return isRecord(value) && typeof value.id === "string" && typeof value.name === "string";
}

function isReportDeveloper(value: unknown): value is ReportDeveloperOption {
  return isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    typeof value.isActive === "boolean" &&
    isTextOrNull(value.archivedAt);
}

function isReportProjectOption(value: unknown): value is ReportProjectOption {
  return isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    typeof value.status === "string" &&
    isTextOrNull(value.archivedAt);
}

export function isReportsOptions(value: unknown): value is ReportsOptions {
  return isRecord(value) &&
    Array.isArray(value.developers) &&
    value.developers.every(isReportDeveloper) &&
    Array.isArray(value.projects) &&
    value.projects.every(isReportProjectOption);
}

function isWorkSummary(value: unknown): value is WorkReportSummary {
  if (!isRecord(value)) return false;
  const taskCounts = value.taskCounts;
  if (!isRecord(taskCounts)) return false;
  return typeof value.daysLogged === "number" &&
    typeof value.daysEnded === "number" &&
    ["total", "notStarted", "inProgress", "completed", "blocked"]
      .every(key => typeof taskCounts[key] === "number");
}

function isWorkTask(value: unknown): value is WorkTaskReport {
  return isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.title === "string" &&
    isTextOrNull(value.description) &&
    ["NOT_STARTED", "IN_PROGRESS", "COMPLETED", "BLOCKED"].includes(String(value.status)) &&
    typeof value.priority === "string" &&
    isTextOrNull(value.progressNotes) &&
    isTextOrNull(value.blockedReason) &&
    isTextOrNull(value.dueDate) &&
    isTextOrNull(value.completedAt) &&
    typeof value.createdAt === "string" &&
    (value.project === null || isNamedEntity(value.project)) &&
    isTextOrNull(value.carriedFrom);
}

function isWorkLog(value: unknown): value is WorkLogReport {
  return isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.workDate === "string" &&
    (value.status === "OPEN" || value.status === "ENDED") &&
    ["workPlan", "pendingClientMessages", "followUpTasks", "importantNotes", "problemsFaced", "clientCommunicationSummary", "developerUpdates", "tomorrowPlan"]
      .every(key => isTextOrNull(value[key])) &&
    typeof value.startedAt === "string" &&
    isTextOrNull(value.endedAt) &&
    Array.isArray(value.projects) &&
    value.projects.every(isNamedEntity) &&
    Array.isArray(value.tasks) &&
    value.tasks.every(isWorkTask);
}

export function isMonthlySummaryReport(value: unknown): value is MonthlySummaryReport {
  if (!isRecord(value) || typeof value.month !== "string" || !isWorkSummary(value.work)) return false;
  return value.workspace === null || (
    isRecord(value.workspace) &&
    typeof value.workspace.activeProjects === "number" &&
    typeof value.workspace.projectUpdates === "number" &&
    typeof value.workspace.evaluations === "number"
  );
}

export function isMyWorkReport(value: unknown): value is MyWorkReport {
  return isRecord(value) &&
    typeof value.month === "string" &&
    isWorkSummary(value.summary) &&
    Array.isArray(value.logs) &&
    value.logs.every(isWorkLog);
}

export function isDeveloperPerformanceReport(value: unknown): value is DeveloperPerformanceReport {
  return isRecord(value) &&
    typeof value.month === "string" &&
    isReportDeveloper(value.developer) &&
    typeof value.total === "number" &&
    Array.isArray(value.evaluations) &&
    value.evaluations.every(evaluation =>
      isRecord(evaluation) &&
      typeof evaluation.id === "string" &&
      typeof evaluation.evaluationDate === "string" &&
      ["goodPoints", "improvementAreas", "workQuality", "communicationQuality", "taskCompletion"]
        .every(key => isTextOrNull(evaluation[key])) &&
      typeof evaluation.overallObservation === "string" &&
      (typeof evaluation.rating === "number" || evaluation.rating === null) &&
      (evaluation.project === null || isNamedEntity(evaluation.project)) &&
      isRecord(evaluation.evaluator) &&
      typeof evaluation.evaluator.name === "string",
    );
}

export function isProjectReport(value: unknown): value is ProjectReport {
  if (!isRecord(value) || typeof value.month !== "string" || !isRecord(value.project)) return false;
  const project = value.project;
  return typeof project.id === "string" &&
    typeof project.name === "string" &&
    typeof project.clientName === "string" &&
    typeof project.status === "string" &&
    typeof project.priority === "string" &&
    typeof project.progress === "number" &&
    isTextOrNull(project.startDate) &&
    isTextOrNull(project.deadline) &&
    typeof project.clientStatus === "string" &&
    typeof project.excludeFromDeveloperFeedback === "boolean" &&
    isTextOrNull(project.archivedAt) &&
    Array.isArray(value.currentDevelopers) &&
    value.currentDevelopers.every(isNamedEntity) &&
    Array.isArray(value.updates) &&
    value.updates.every(update =>
      isRecord(update) &&
      typeof update.id === "string" &&
      typeof update.kind === "string" &&
      isTextOrNull(update.note) &&
      isTextOrNull(update.previousStatus) &&
      isTextOrNull(update.newStatus) &&
      (typeof update.previousProgress === "number" || update.previousProgress === null) &&
      (typeof update.newProgress === "number" || update.newProgress === null) &&
      typeof update.createdAt === "string" &&
      isRecord(update.actor) &&
      typeof update.actor.name === "string",
    );
}
