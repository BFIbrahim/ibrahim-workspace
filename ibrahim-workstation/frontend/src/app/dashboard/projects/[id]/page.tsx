import { AlertCircle, ArrowLeft, ArrowUpRight, Pencil, RotateCcw } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ProjectArchiveAction } from "@/components/project-archive-action";
import { ProjectAssignments } from "@/components/project-assignments";
import { getDevelopers, getProjectAssignments } from "@/lib/developers";
import type { ProjectDataResult, ProjectDetailData } from "@/lib/projects";
import { getProject } from "@/lib/projects";
import { getWorkspaceTimeZone } from "@/lib/workspace-settings";

function humanize(value: string) {
  return value.toLowerCase().replaceAll("_", " ");
}

function dateLabel(value: string | null, timeZone: string) {
  if (!value) return "Not set";
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
  return new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: dateOnly ? "UTC" : timeZone })
    .format(new Date(value.length === 10 ? `${value}T00:00:00.000Z` : value));
}

function loadFailure(result: Exclude<ProjectDataResult<ProjectDetailData>, { kind: "ok" }>) {
  if (result.kind === "unauthenticated") redirect("/login");
  if (result.kind === "not-found") {
    return <section className="rounded-xl border bg-card p-6"><h1 className="font-semibold">Project not found</h1><p className="mt-2 text-sm text-muted-foreground">This project may have been removed or is no longer available.</p><Link className="mt-4 inline-block text-sm font-semibold text-primary underline underline-offset-4" href="/dashboard/projects">Back to projects</Link></section>;
  }
  if (result.kind === "forbidden") {
    return <section className="rounded-xl border bg-card p-6"><h1 className="font-semibold">Access unavailable</h1><p className="mt-2 text-sm text-muted-foreground">Project management is available to administrators and managers.</p></section>;
  }
  return <section className="rounded-xl border border-amber-200 bg-amber-50 p-6" role="alert"><h1 className="font-semibold text-amber-950">Project details could not be loaded</h1><p className="mt-2 text-sm text-amber-900">The project service is temporarily unavailable. Please try again later.</p></section>;
}

function renderChanges(changes: unknown) {
  if (typeof changes !== "object" || changes === null || Array.isArray(changes)) return null;
  const entries = Object.entries(changes);
  if (entries.length === 0) return null;
  return <ul className="mt-2 space-y-1 text-xs text-muted-foreground">{entries.slice(0, 6).map(([field, change]) => {
    if (typeof change === "object" && change !== null && !Array.isArray(change) && "from" in change && "to" in change) {
      return <li key={field}><span className="font-medium capitalize text-foreground">{humanize(field)}:</span> {String(change.from ?? "—")} → {String(change.to ?? "—")}</li>;
    }
    return <li key={field}><span className="font-medium capitalize text-foreground">{humanize(field)}:</span> {String(change ?? "—")}</li>;
  })}</ul>;
}

export default async function ProjectDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: string; assignmentPage?: string }>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const parsedPage = Number(query.page ?? "1");
  const historyPage = Number.isInteger(parsedPage) && parsedPage >= 1 && parsedPage <= 1000 ? parsedPage : 1;
  const result = await getProject(id, historyPage);
  if (result.kind !== "ok") return loadFailure(result);
  const timeZone = await getWorkspaceTimeZone();
  if (!timeZone) return <section className="rounded-xl border border-amber-200 bg-amber-50 p-6" role="alert"><AlertCircle aria-hidden="true" className="size-5 text-amber-700" /><h1 className="mt-3 font-semibold text-amber-950">Workspace timezone is unavailable</h1><p className="mt-2 text-sm text-amber-900">Please check the settings service and try again.</p></section>;
  const { project, history } = result.data;
  const parsedAssignmentPage = Number(query.assignmentPage ?? "1");
  const assignmentPage = Number.isInteger(parsedAssignmentPage) && parsedAssignmentPage >= 1 && parsedAssignmentPage <= 1000 ? parsedAssignmentPage : 1;
  const [assignmentResult, developersResult] = await Promise.all([
    getProjectAssignments(project.id, assignmentPage),
    getDevelopers("status=active&archived=active&page=1&pageSize=50"),
  ]);
  const assignments = assignmentResult.kind === "ok" ? assignmentResult.data : null;
  const activeDevelopers = developersResult.kind === "ok" ? developersResult.data.items : [];
  const activeDeveloperCount = developersResult.kind === "ok" ? developersResult.data.total : 0;
  const historyPages = Math.max(1, Math.ceil(history.total / history.pageSize));
  const baseUrl = `/dashboard/projects/${encodeURIComponent(project.id)}`;

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground" href="/dashboard/projects"><ArrowLeft aria-hidden="true" className="size-4" /> All projects</Link>
        <div className="flex items-center gap-2">
          {!project.archivedAt && <Link className="inline-flex items-center gap-2 rounded-lg border bg-white px-3.5 py-2.5 text-sm font-medium hover:bg-muted" href={`${baseUrl}/edit`}><Pencil aria-hidden="true" className="size-4" /> Edit</Link>}
          <ProjectArchiveAction archived={Boolean(project.archivedAt)} projectId={project.id} />
        </div>
      </div>

      <section className="rounded-xl border bg-card p-5 shadow-sm sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{project.name}</h1>
              {project.archivedAt && <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">Archived</span>}
            </div>
            <p className="mt-2 text-sm text-muted-foreground">{project.clientName}{project.websiteUrl && <> · <a className="text-primary underline underline-offset-4" href={project.websiteUrl} rel="noreferrer" target="_blank">{project.websiteUrl}</a></>}</p>
          </div>
          <span className="rounded-full bg-primary/10 px-3 py-1.5 text-xs font-semibold capitalize text-primary">{humanize(project.status)}</span>
        </div>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[
            ["Priority", humanize(project.priority)],
            ["Client status", humanize(project.clientStatus)],
            ["Start date", dateLabel(project.startDate, timeZone)],
            ["Deadline", dateLabel(project.deadline, timeZone)],
          ].map(([label, value]) => <div className="rounded-lg bg-muted/60 p-4" key={label}><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1.5 text-sm font-semibold capitalize">{value}</p></div>)}
        </div>
        <div className="mt-5">
          <div className="mb-2 flex justify-between text-sm"><span className="font-medium">Progress</span><span>{project.progress}%</span></div>
          <div aria-label={`${project.progress}% complete`} className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${project.progress}%` }} /></div>
        </div>
        <div className="mt-6 grid gap-5 border-t pt-5 sm:grid-cols-2">
          <div><h2 className="text-sm font-semibold">Description</h2><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-muted-foreground">{project.description || "No description added."}</p></div>
          <div><h2 className="text-sm font-semibold">Next action</h2><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-muted-foreground">{project.nextAction || "No next action set."}</p></div>
          <div><h2 className="text-sm font-semibold">Internal notes</h2><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-muted-foreground">{project.internalNotes || "No internal notes."}</p></div>
          <div><h2 className="text-sm font-semibold">Developer feedback</h2><p className="mt-2 text-sm leading-6 text-muted-foreground">{project.excludeFromDeveloperFeedback ? "Excluded from evaluations and performance reports." : "Eligible for developer evaluations and performance reports."}</p></div>
          <div className="text-xs leading-5 text-muted-foreground">
            <p>Created by {project.createdBy.name} · {dateLabel(project.createdAt, timeZone)}</p>
            <p className="mt-1">Last updated {dateLabel(project.lastUpdateAt, timeZone)}</p>
            {project.archivedAt && <p className="mt-1">Archived {dateLabel(project.archivedAt, timeZone)}</p>}
          </div>
        </div>
      </section>

      <ProjectAssignments
        archived={Boolean(project.archivedAt)}
        assignments={assignments}
        developers={activeDevelopers}
        developerCount={activeDeveloperCount}
        developerListAvailable={developersResult.kind === "ok"}
        projectId={project.id}
        timeZone={timeZone}
      />

      <section className="mt-6 rounded-xl border bg-card p-5 shadow-sm sm:p-6">
        <div className="mb-5 flex items-center gap-3">
          <span className="grid size-9 place-items-center rounded-lg bg-sky-50 text-sky-700"><ArrowUpRight aria-hidden="true" className="size-[18px]" /></span>
          <div><h2 className="text-base font-semibold">Project activity</h2><p className="mt-1 text-xs text-muted-foreground">Recorded changes, statuses, and progress, newest first.</p></div>
        </div>
        {history.items.length === 0 ? <p className="rounded-lg bg-muted/70 px-4 py-5 text-sm text-muted-foreground">No activity has been recorded yet.</p> : (
          <ol className="divide-y">
            {history.items.map(item => (
              <li className="py-4 first:pt-1 last:pb-1" key={item.id}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold capitalize">{humanize(item.kind)}</p>
                  <time className="text-xs text-muted-foreground" dateTime={item.createdAt}>{dateLabel(item.createdAt, timeZone)}</time>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{item.actor.name}
                  {item.previousStatus && item.newStatus && ` · ${humanize(item.previousStatus)} → ${humanize(item.newStatus)}`}
                  {item.previousProgress !== null && item.newProgress !== null && ` · ${item.previousProgress}% → ${item.newProgress}%`}
                </p>
                {item.note && <p className="mt-2 whitespace-pre-wrap text-sm leading-5 text-muted-foreground">{item.note}</p>}
                {renderChanges(item.changes)}
              </li>
            ))}
          </ol>
        )}
        {historyPages > 1 && <nav aria-label="Project activity pages" className="mt-4 flex items-center justify-between border-t pt-4">
          <Link aria-disabled={history.page <= 1} className={`rounded-lg border px-3 py-2 text-sm ${history.page <= 1 ? "pointer-events-none opacity-50" : "hover:bg-muted"}`} href={`${baseUrl}?page=${Math.max(1, history.page - 1)}`}><RotateCcw aria-hidden="true" className="mr-2 inline size-3.5" />Older</Link>
          <span className="text-xs text-muted-foreground">Page {history.page} of {historyPages}</span>
          <Link aria-disabled={history.page >= historyPages} className={`rounded-lg border px-3 py-2 text-sm ${history.page >= historyPages ? "pointer-events-none opacity-50" : "hover:bg-muted"}`} href={`${baseUrl}?page=${Math.min(historyPages, history.page + 1)}`}>Newer</Link>
        </nav>}
      </section>
    </>
  );
}
