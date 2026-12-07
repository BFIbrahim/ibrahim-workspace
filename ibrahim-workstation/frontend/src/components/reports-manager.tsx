"use client";

import { useEffect, useState } from "react";
import { AlertCircle, Download, FileText, LoaderCircle } from "lucide-react";
import {
  isDeveloperPerformanceReport,
  isMonthlySummaryReport,
  isMyWorkReport,
  isProjectReport,
  isReportsOptions,
} from "@/lib/reports";
import type {
  DeveloperPerformanceReport,
  MonthlySummaryReport,
  MyWorkReport,
  ProjectReport,
  ReportsOptions,
} from "@/lib/reports";

type ReportKind = "monthly-summary" | "my-work" | "developer-performance" | "project";
type LoadedReport =
  | { kind: "monthly-summary"; data: MonthlySummaryReport }
  | { kind: "my-work"; data: MyWorkReport }
  | { kind: "developer-performance"; data: DeveloperPerformanceReport }
  | { kind: "project"; data: ProjectReport };

const fieldClass = "mt-1.5 w-full rounded-lg border bg-white px-3 py-2.5 text-sm";

function dateLabel(value: string, timeZone: string) {
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
  return new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: dateOnly ? "UTC" : timeZone })
    .format(new Date(value.length === 10 ? `${value}T00:00:00.000Z` : value));
}

function humanize(value: string) {
  return value.toLowerCase().replaceAll("_", " ");
}

function formatField(value: string | null) {
  return value?.trim() ?? "";
}

function WorkSummary({ summary }: { summary: MonthlySummaryReport["work"] }) {
  const metrics = [
    ["Workdays recorded", summary.daysLogged],
    ["Workdays ended", summary.daysEnded],
    ["Tasks recorded", summary.taskCounts.total],
    ["Completed tasks", summary.taskCounts.completed],
    ["In progress", summary.taskCounts.inProgress],
    ["Blocked", summary.taskCounts.blocked],
    ["Not started", summary.taskCounts.notStarted],
  ] as const;
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {metrics.map(([label, value]) => (
        <div className="rounded-lg border bg-white p-4" key={label}>
          <p className="text-xs text-muted-foreground">{label}</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">{value.toLocaleString("en-US")}</p>
        </div>
      ))}
    </div>
  );
}

function MonthlySummaryView({ report }: { report: MonthlySummaryReport }) {
  return (
    <div className="space-y-6">
      <section>
        <h2 className="mb-3 text-base font-semibold">Your monthly work</h2>
        <WorkSummary summary={report.work} />
        <p className="mt-3 text-xs text-muted-foreground">Task counts reflect the latest saved status for tasks recorded in this month.</p>
      </section>
      {report.workspace && (
        <section>
          <h2 className="mb-3 text-base font-semibold">Workspace activity</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            {[
              ["Active projects", report.workspace.activeProjects],
              ["Project updates", report.workspace.projectUpdates],
              ["Developer evaluations", report.workspace.evaluations],
            ].map(([label, value]) => (
              <div className="rounded-lg border bg-white p-4" key={label}>
                <p className="text-xs text-muted-foreground">{label}</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums">{Number(value).toLocaleString("en-US")}</p>
              </div>
            ))}
          </div>
        </section>
      )}
      {report.work.daysLogged === 0 && <p className="rounded-lg bg-muted/60 p-4 text-sm text-muted-foreground">No daily work logs were recorded for this month.</p>}
    </div>
  );
}

function MyWorkView({ report, timeZone }: { report: MyWorkReport; timeZone: string }) {
  return (
    <div className="space-y-5">
      <section>
        <h2 className="mb-3 text-base font-semibold">Monthly totals</h2>
        <WorkSummary summary={report.summary} />
        <p className="mt-3 text-xs text-muted-foreground">Task status is the latest saved status; earlier progress notes remain in each task’s history.</p>
      </section>
      {report.logs.length === 0 ? <p className="rounded-lg bg-muted/60 p-4 text-sm text-muted-foreground">No daily work logs were recorded for this month.</p> : (
        <div className="space-y-4">
          {report.logs.map(log => (
            <article className="reports-print-card rounded-lg border bg-white p-4 sm:p-5" key={log.id}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold">{dateLabel(log.workDate, timeZone)}</h3>
                <span className="rounded-full bg-muted px-2.5 py-1 text-xs capitalize">{humanize(log.status)}</span>
              </div>
              {log.projects.length > 0 && <p className="mt-2 text-xs text-muted-foreground">Projects: {log.projects.map(project => project.name).join(", ")}</p>}
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {[
                  ["Work plan", log.workPlan],
                  ["Pending client messages", log.pendingClientMessages],
                  ["Follow-up tasks", log.followUpTasks],
                  ["Important notes", log.importantNotes],
                  ["Problems or blockers", log.problemsFaced],
                  ["Client communication", log.clientCommunicationSummary],
                  ["Developer updates", log.developerUpdates],
                  ["Tomorrow plan", log.tomorrowPlan],
                ].filter(([, value]) => formatField(value)).map(([label, value]) => (
                  <div className="whitespace-pre-wrap text-sm" key={label}>
                    <p className="text-xs font-medium text-muted-foreground">{label}</p>
                    <p className="mt-1">{value}</p>
                  </div>
                ))}
              </div>
              {log.tasks.length > 0 && (
                <div className="mt-4 border-t pt-3">
                  <h4 className="text-xs font-semibold">Tasks</h4>
                  <ul className="mt-2 space-y-2">
                    {log.tasks.map(task => (
                      <li className="reports-print-card rounded-md bg-muted/40 p-3" key={`${task.id}-${task.carriedFrom ?? "original"}`}>
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <span className="text-sm font-medium">{task.title}</span>
                          <span className="text-xs capitalize text-muted-foreground">{humanize(task.status)} · {humanize(task.priority)}</span>
                        </div>
                        {task.carriedFrom && <p className="mt-1 text-xs text-muted-foreground">Carried from {dateLabel(task.carriedFrom, timeZone)}</p>}
                        {task.description && <p className="mt-1 whitespace-pre-wrap text-sm">{task.description}</p>}
                        {task.progressNotes && <p className="mt-1 whitespace-pre-wrap text-xs text-muted-foreground">Progress: {task.progressNotes}</p>}
                        {task.blockedReason && <p className="mt-1 whitespace-pre-wrap text-xs text-amber-800">Blocked because: {task.blockedReason}</p>}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

function DeveloperPerformanceView({ report, timeZone }: { report: DeveloperPerformanceReport; timeZone: string }) {
  return (
    <div className="space-y-4">
      <section className="rounded-lg border bg-white p-4">
        <h2 className="text-lg font-semibold">{report.developer.name}</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {report.total} {report.total === 1 ? "dated evaluation" : "dated evaluations"} · {report.developer.isActive ? "Active" : "Inactive"}
        </p>
        <p className="mt-2 text-xs text-muted-foreground">Written feedback and manual ratings are shown as recorded. No performance score or average rating is calculated.</p>
      </section>
      {report.evaluations.length === 0 ? <p className="rounded-lg bg-muted/60 p-4 text-sm text-muted-foreground">No eligible evaluations were recorded for this developer in this month.</p> : (
        <div className="space-y-3">
          {report.evaluations.map(evaluation => (
            <article className="reports-print-card rounded-lg border bg-white p-4" key={evaluation.id}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold">{dateLabel(evaluation.evaluationDate, timeZone)}</h3>
                <span className="text-xs text-muted-foreground">{evaluation.project?.name ?? "Personal work"} · Recorded by {evaluation.evaluator.name}</span>
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {[
                  ["Overall observation", evaluation.overallObservation],
                  ["Good points", evaluation.goodPoints],
                  ["Areas to improve", evaluation.improvementAreas],
                  ["Work quality", evaluation.workQuality],
                  ["Communication quality", evaluation.communicationQuality],
                  ["Task completion", evaluation.taskCompletion],
                  ["Manual rating", evaluation.rating === null ? null : `${evaluation.rating} / 5`],
                ].filter(([, value]) => value !== null && value !== "").map(([label, value]) => (
                  <div className="whitespace-pre-wrap text-sm" key={label}>
                    <p className="text-xs font-medium text-muted-foreground">{label}</p>
                    <p className="mt-1">{value}</p>
                  </div>
                ))}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

function ProjectReportView({ report, timeZone }: { report: ProjectReport; timeZone: string }) {
  const project = report.project;
  return (
    <div className="space-y-5">
      <section className="rounded-lg border bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">{project.name}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{project.clientName}</p>
          </div>
          <span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium capitalize text-primary">{humanize(project.status)}</span>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["Priority", humanize(project.priority)],
            ["Client status", humanize(project.clientStatus)],
            ["Start date", project.startDate ? dateLabel(project.startDate, timeZone) : "Not set"],
            ["Deadline", project.deadline ? dateLabel(project.deadline, timeZone) : "Not set"],
          ].map(([label, value]) => (
            <div className="rounded-md bg-muted/50 p-3" key={label}>
              <p className="text-xs text-muted-foreground">{label}</p>
              <p className="mt-1 text-sm font-medium capitalize">{value}</p>
            </div>
          ))}
        </div>
        <div className="mt-4">
          <div className="mb-1.5 flex justify-between text-xs"><span>Current progress</span><span>{project.progress}%</span></div>
          <div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full bg-primary" style={{ width: `${project.progress}%` }} /></div>
        </div>
        <div className="mt-4 border-t pt-3">
          <h3 className="text-xs font-semibold">Current developers</h3>
          <p className="mt-1 text-sm text-muted-foreground">{report.currentDevelopers.length ? report.currentDevelopers.map(developer => developer.name).join(", ") : "No developers currently assigned."}</p>
        </div>
      </section>
      <section>
        <h3 className="mb-3 text-base font-semibold">Project activity this month</h3>
        {report.updates.length === 0 ? <p className="rounded-lg bg-muted/60 p-4 text-sm text-muted-foreground">No project updates were recorded during this month.</p> : (
          <ol className="divide-y rounded-lg border bg-white px-4">
            {report.updates.map(update => (
              <li className="reports-print-card py-3" key={update.id}>
                <div className="flex flex-wrap justify-between gap-2">
                  <p className="text-sm font-medium capitalize">{humanize(update.kind)}</p>
                  <time className="text-xs text-muted-foreground">{dateLabel(update.createdAt, timeZone)} · {update.actor.name}</time>
                </div>
                {update.note && <p className="mt-1 whitespace-pre-wrap text-sm">{update.note}</p>}
                {update.previousStatus && update.newStatus && <p className="mt-1 text-xs text-muted-foreground">Status: {humanize(update.previousStatus)} → {humanize(update.newStatus)}</p>}
                {update.previousProgress !== null && update.newProgress !== null && <p className="mt-1 text-xs text-muted-foreground">Progress: {update.previousProgress}% → {update.newProgress}%</p>}
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}

export function ReportsManager({
  canManageReports,
  initialMonth,
  timeZone,
}: {
  canManageReports: boolean;
  initialMonth: string;
  timeZone: string;
}) {
  const [kind, setKind] = useState<ReportKind>("monthly-summary");
  const [month, setMonth] = useState(initialMonth);
  const [developerId, setDeveloperId] = useState("");
  const [projectId, setProjectId] = useState("");
  const [options, setOptions] = useState<ReportsOptions | null>(null);
  const [optionsError, setOptionsError] = useState("");
  const [reportResult, setReportResult] = useState<{
    key: string;
    report: LoadedReport | null;
    error: string;
  } | null>(null);
  const requestKey = `${kind}:${month}:${kind === "developer-performance" ? developerId : kind === "project" ? projectId : ""}`;
  const requestValid = Boolean(month) &&
    (kind !== "developer-performance" || Boolean(developerId)) &&
    (kind !== "project" || Boolean(projectId));
  const report = reportResult?.key === requestKey ? reportResult.report : null;
  const error = reportResult?.key === requestKey ? reportResult.error : "";
  const loading = requestValid && reportResult?.key !== requestKey;

  useEffect(() => {
    if (!canManageReports) return;
    const controller = new AbortController();
    void fetch("/api/reports/options", { cache: "no-store", signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error(response.status === 403 ? "You do not have permission to view management reports." : "Report filters could not be loaded.");
        const result: unknown = await response.json();
        if (!isReportsOptions(result)) throw new Error("The reports service returned invalid filter data.");
        setOptions(result);
      })
      .catch(caught => {
        if (!controller.signal.aborted) setOptionsError(caught instanceof Error ? caught.message : "Report filters could not be loaded.");
      });
    return () => controller.abort();
  }, [canManageReports]);

  useEffect(() => {
    if (!requestValid) return;
    const controller = new AbortController();
    const query = new URLSearchParams({ month });
    let endpoint: string;
    if (kind === "monthly-summary") endpoint = "monthly-summary";
    else if (kind === "my-work") endpoint = "my-work";
    else if (kind === "developer-performance") {
      endpoint = "developer-performance";
      query.set("developerId", developerId);
    } else {
      endpoint = "project";
      query.set("projectId", projectId);
    }

    void fetch(`/api/reports/${endpoint}?${query}`, { cache: "no-store", signal: controller.signal })
      .then(async response => {
        if (!response.ok) {
          if (response.status === 401) throw new Error("Your session has expired. Sign in again to continue.");
          if (response.status === 403) throw new Error("You do not have permission to view this report.");
          if (response.status === 404) throw new Error("The selected developer or project could not be found.");
          throw new Error("The report could not be loaded. Please try again.");
        }
        const result: unknown = await response.json();
        if (kind === "monthly-summary" && isMonthlySummaryReport(result)) setReportResult({ key: requestKey, report: { kind, data: result }, error: "" });
        else if (kind === "my-work" && isMyWorkReport(result)) setReportResult({ key: requestKey, report: { kind, data: result }, error: "" });
        else if (kind === "developer-performance" && isDeveloperPerformanceReport(result)) setReportResult({ key: requestKey, report: { kind, data: result }, error: "" });
        else if (kind === "project" && isProjectReport(result)) setReportResult({ key: requestKey, report: { kind, data: result }, error: "" });
        else throw new Error("The reports service returned invalid report data.");
      })
      .catch(caught => {
        if (!controller.signal.aborted) {
          setReportResult({
            key: requestKey,
            report: null,
            error: caught instanceof Error ? caught.message : "The report could not be loaded.",
          });
        }
      });
    return () => controller.abort();
  }, [kind, month, developerId, projectId, requestKey, requestValid]);

  function printReport() {
    window.print();
  }

  const managerReport = kind === "developer-performance" || kind === "project";
  const printReady = report?.kind === kind;

  return (
    <div>
      <section className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end print:hidden">
        <div>
          <p className="text-sm font-medium text-primary">Workspace insights</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">Reports</h1>
          <p className="mt-2 max-w-3xl text-sm text-muted-foreground">Review monthly work, developer feedback, and project activity. Ratings remain manual; no performance score is calculated.</p>
        </div>
        <button className="inline-flex items-center justify-center gap-2 self-start rounded-lg border bg-white px-4 py-2.5 text-sm font-semibold hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50 sm:self-auto" disabled={!printReady || loading} onClick={printReport} type="button">
          <Download aria-hidden="true" className="size-4" /> Print / Save PDF
        </button>
      </section>

      <section className="reports-print-hide mb-5 rounded-xl border bg-card p-4 sm:p-5 print:hidden">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <label className="text-xs font-medium">Report
            <select className={fieldClass} onChange={event => setKind(event.target.value as ReportKind)} value={kind}>
              <option value="monthly-summary">Combined monthly summary</option>
              <option value="my-work">My monthly work</option>
              {canManageReports && <>
                <option value="developer-performance">Individual developer performance</option>
                <option value="project">Project report</option>
              </>}
            </select>
          </label>
          <label className="text-xs font-medium">Month
            <input className={fieldClass} onChange={event => setMonth(event.target.value)} type="month" value={month} />
          </label>
          {kind === "developer-performance" && (
            <label className="text-xs font-medium">Developer
              <select className={fieldClass} disabled={!options?.developers.length} onChange={event => setDeveloperId(event.target.value)} value={developerId}>
                <option value="">Select a developer</option>
                {options?.developers.map(developer => <option key={developer.id} value={developer.id}>{developer.name}{developer.archivedAt ? " · Archived" : !developer.isActive ? " · Inactive" : ""}</option>)}
              </select>
            </label>
          )}
          {kind === "project" && (
            <label className="text-xs font-medium">Project
              <select className={fieldClass} disabled={!options?.projects.length} onChange={event => setProjectId(event.target.value)} value={projectId}>
                <option value="">Select a project</option>
                {options?.projects.map(project => <option key={project.id} value={project.id}>{project.name}{project.archivedAt ? " · Archived" : ""}</option>)}
              </select>
            </label>
          )}
        </div>
        {optionsError && <p className="mt-3 text-sm text-red-700" role="alert">{optionsError}</p>}
        {managerReport && !optionsError && options && options.developers.length === 0 && kind === "developer-performance" && <p className="mt-3 text-sm text-muted-foreground">No developer profiles are available.</p>}
        {managerReport && !optionsError && options && options.projects.length === 0 && kind === "project" && <p className="mt-3 text-sm text-muted-foreground">No projects are available.</p>}
      </section>

      <section className="reports-print-area rounded-xl border bg-card p-4 sm:p-6 print:border-0 print:bg-white print:p-0">
        <div className="mb-5 border-b pb-4">
          <p className="text-xs font-medium uppercase tracking-wide text-primary">Ibrahim Workstation · Monthly report</p>
          <h2 className="mt-1 text-xl font-semibold">
            {kind === "monthly-summary" ? "Combined monthly summary" : kind === "my-work" ? "My monthly work" : kind === "developer-performance" ? "Individual developer performance" : "Project report"}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">{month || "Select a month"}</p>
        </div>
        {loading && <p className="flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> Loading report…</p>}
        {error && <p className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800" role="alert"><AlertCircle aria-hidden="true" className="size-4" />{error}</p>}
        {!loading && !error && !printReady && kind === "developer-performance" && <p className="text-sm text-muted-foreground">Choose a developer to load this report.</p>}
        {!loading && !error && !printReady && kind === "project" && <p className="text-sm text-muted-foreground">Choose a project to load this report.</p>}
        {!loading && !error && printReady && report.kind === "monthly-summary" && <MonthlySummaryView report={report.data} />}
        {!loading && !error && printReady && report.kind === "my-work" && <MyWorkView report={report.data} timeZone={timeZone} />}
        {!loading && !error && printReady && report.kind === "developer-performance" && <DeveloperPerformanceView report={report.data} timeZone={timeZone} />}
        {!loading && !error && printReady && report.kind === "project" && <ProjectReportView report={report.data} timeZone={timeZone} />}
        <p className="mt-6 hidden border-t pt-3 text-[10px] text-muted-foreground print:block">Generated from records available in the selected month. Task status reflects the latest saved state; no performance score is calculated.</p>
      </section>
      <p className="reports-print-hide mt-3 flex items-center gap-2 text-xs text-muted-foreground print:hidden"><FileText aria-hidden="true" className="size-3.5" />Use Print / Save PDF and choose “Save as PDF” in the browser print dialog.</p>
    </div>
  );
}
