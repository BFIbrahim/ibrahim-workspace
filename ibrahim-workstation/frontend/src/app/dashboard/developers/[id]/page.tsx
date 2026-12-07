import { ArrowLeft, BriefcaseBusiness, CheckCircle2, CircleDashed, Clock3, Pencil, UsersRound } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { DeveloperStateActions } from "@/components/developer-state-actions";
import type { DeveloperDataResult, DeveloperDetail } from "@/lib/developers";
import { getDeveloper, getDeveloperHistory } from "@/lib/developers";
import { getWorkspaceTimeZone } from "@/lib/workspace-settings";

function dateLabel(value: string, timeZone: string) {
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
  const date = dateOnly ? `${value}T00:00:00.000Z` : value;
  return new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: dateOnly ? "UTC" : timeZone }).format(new Date(date));
}

function humanize(value: string) {
  return value.toLowerCase().replaceAll("_", " ");
}

function loadFailure(result: Exclude<DeveloperDataResult<DeveloperDetail>, { kind: "ok" }>) {
  if (result.kind === "unauthenticated") redirect("/login");
  if (result.kind === "not-found") return <section className="rounded-xl border bg-card p-6"><h1 className="font-semibold">Developer not found</h1><p className="mt-2 text-sm text-muted-foreground">This profile may have been removed or is no longer available.</p><Link className="mt-4 inline-block text-sm font-semibold text-primary underline underline-offset-4" href="/dashboard/developers">Back to developers</Link></section>;
  if (result.kind === "forbidden") return <section className="rounded-xl border bg-card p-6"><h1 className="font-semibold">Access unavailable</h1><p className="mt-2 text-sm text-muted-foreground">Developer management is available to administrators and managers.</p></section>;
  return <section className="rounded-xl border border-amber-200 bg-amber-50 p-6" role="alert"><h1 className="font-semibold text-amber-950">Developer details could not be loaded</h1><p className="mt-2 text-sm text-amber-900">The developer service is temporarily unavailable. Please try again later.</p></section>;
}

export default async function DeveloperDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ assignmentPage?: string }>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const parsedPage = Number(query.assignmentPage ?? "1");
  const historyPage = Number.isInteger(parsedPage) && parsedPage >= 1 && parsedPage <= 1000 ? parsedPage : 1;
  const result = await getDeveloper(id);
  if (result.kind !== "ok") return loadFailure(result);
  const timeZone = await getWorkspaceTimeZone();
  if (!timeZone) return <section className="rounded-xl border border-amber-200 bg-amber-50 p-6" role="alert"><h1 className="font-semibold text-amber-950">Workspace timezone is unavailable</h1><p className="mt-2 text-sm text-amber-900">Please check the settings service and try again.</p></section>;
  const historyResult = await getDeveloperHistory(id, historyPage);
  const { developer, recentTasks, taskCounts } = result.data;
  const history = historyResult.kind === "ok" ? historyResult.data : undefined;
  const historyPages = history ? Math.max(1, Math.ceil(history.total / history.pageSize)) : 1;
  const baseUrl = `/dashboard/developers/${encodeURIComponent(developer.id)}`;

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground" href="/dashboard/developers"><ArrowLeft aria-hidden="true" className="size-4" /> All developers</Link>
        <div className="flex flex-wrap items-center gap-3">
          {!developer.archivedAt && <Link className="inline-flex items-center gap-2 rounded-lg border bg-white px-3 py-2 text-sm font-medium hover:bg-muted" href={`${baseUrl}/edit`}><Pencil aria-hidden="true" className="size-4" /> Edit profile</Link>}
          <DeveloperStateActions archived={Boolean(developer.archivedAt)} active={developer.isActive} developerId={developer.id} />
        </div>
      </div>

      <section className="rounded-xl border bg-card p-5 shadow-sm sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{developer.name}</h1>
              {!developer.isActive && <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800">Inactive</span>}
              {developer.archivedAt && <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">Archived</span>}
            </div>
            <p className="mt-2 text-sm text-muted-foreground">{developer.email || "No email provided"}{developer.contactInformation && ` · ${developer.contactInformation}`}</p>
          </div>
          <p className="text-xs text-muted-foreground">Profile created by {developer.createdBy.name} · {dateLabel(developer.createdAt, timeZone)}</p>
        </div>
        <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            { label: "Current projects", count: developer.assignments.length, icon: BriefcaseBusiness },
            { label: "Not started", count: taskCounts.NOT_STARTED ?? 0, icon: CircleDashed },
            { label: "In progress", count: taskCounts.IN_PROGRESS ?? 0, icon: Clock3 },
            { label: "Completed tasks", count: taskCounts.COMPLETED ?? 0, icon: CheckCircle2 },
          ].map(item => {
            const Icon = item.icon;
            return <div className="rounded-lg bg-muted/60 p-4" key={item.label}><div className="flex items-center gap-2 text-xs text-muted-foreground"><Icon aria-hidden="true" className="size-3.5" />{item.label}</div><p className="mt-2 text-2xl font-semibold">{item.count.toLocaleString("en-US")}</p></div>;
          })}
        </div>
        <div className="mt-5 grid gap-5 border-t pt-5 sm:grid-cols-2">
          <div><h2 className="text-sm font-semibold">Internal notes</h2><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-muted-foreground">{developer.internalNotes || "No internal notes."}</p></div>
          <div><h2 className="text-sm font-semibold">Current project allocations</h2>
            {developer.assignments.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">No projects currently assigned.</p> : <ul className="mt-2 space-y-2">{developer.assignments.map(assignment => <li key={assignment.id}><Link className="inline-flex items-center gap-2 text-sm font-medium text-primary underline underline-offset-4" href={`/dashboard/projects/${encodeURIComponent(assignment.project.id)}`}><BriefcaseBusiness aria-hidden="true" className="size-3.5" />{assignment.project.name}</Link><span className="ml-2 text-xs capitalize text-muted-foreground">{humanize(assignment.project.status)}</span></li>)}</ul>}
            <p className="mt-2 text-xs leading-5 text-muted-foreground">Assignments can change day to day. Earlier assignments remain in the history and are not carried forward automatically.</p>
          </div>
        </div>
      </section>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <section className="rounded-xl border bg-card p-5 shadow-sm sm:p-6">
          <div className="mb-4 flex items-center gap-3"><span className="grid size-9 place-items-center rounded-lg bg-violet-50 text-violet-700"><UsersRound aria-hidden="true" className="size-[18px]" /></span><div><h2 className="text-base font-semibold">Project assignment history</h2><p className="mt-1 text-xs text-muted-foreground">Who assigned or unassigned this developer, and when.</p></div></div>
          {!history ? <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900" role="alert">Assignment history is temporarily unavailable.</p> : history.items.length === 0 ? <p className="rounded-lg bg-muted/70 px-4 py-5 text-sm text-muted-foreground">No assignment changes recorded yet.</p> : (
            <ol className="divide-y">{history.items.map(item => <li className="py-3 first:pt-1 last:pb-1" key={item.id}><p className="text-sm"><Link className="font-medium text-primary underline underline-offset-4" href={`/dashboard/projects/${encodeURIComponent(item.assignment.project.id)}`}>{item.assignment.project.name}</Link> · {item.kind === "ASSIGNED" ? "assigned" : "unassigned"}</p><p className="mt-1 text-xs text-muted-foreground">{item.actor.name} · {dateLabel(item.occurredAt, timeZone)}</p></li>)}</ol>
          )}
          {history && historyPages > 1 && <nav aria-label="Developer assignment history pages" className="mt-3 flex items-center justify-between border-t pt-3">
            <Link aria-disabled={history.page <= 1} className={`rounded-lg border px-3 py-2 text-xs ${history.page <= 1 ? "pointer-events-none opacity-50" : "hover:bg-muted"}`} href={`${baseUrl}?assignmentPage=${Math.max(1, history.page - 1)}`}>Previous</Link><span className="text-xs text-muted-foreground">Page {history.page} of {historyPages}</span><Link aria-disabled={history.page >= historyPages} className={`rounded-lg border px-3 py-2 text-xs ${history.page >= historyPages ? "pointer-events-none opacity-50" : "hover:bg-muted"}`} href={`${baseUrl}?assignmentPage=${history.page + 1}`}>Next</Link>
          </nav>}
        </section>

        <section className="rounded-xl border bg-card p-5 shadow-sm sm:p-6">
          <div className="mb-4 flex items-center gap-3"><span className="grid size-9 place-items-center rounded-lg bg-emerald-50 text-emerald-700"><Clock3 aria-hidden="true" className="size-[18px]" /></span><div><h2 className="text-base font-semibold">Recorded work</h2><p className="mt-1 text-xs text-muted-foreground">Recent tasks linked to their original workday.</p></div></div>
          {recentTasks.length === 0 ? <p className="rounded-lg bg-muted/70 px-4 py-5 text-sm text-muted-foreground">Daily task records will appear here when the Daily Work stage is implemented.</p> : (
            <ol className="divide-y">{recentTasks.map(task => <li className="py-3 first:pt-1 last:pb-1" key={task.id}><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-medium">{task.title}</p><span className="rounded-full bg-muted px-2 py-1 text-[11px] capitalize">{humanize(task.status)}</span></div><p className="mt-1 text-xs text-muted-foreground">{task.project?.name ?? "No project"} · {dateLabel(task.dailyWorkLog.workDate, timeZone)}</p></li>)}</ol>
          )}
        </section>
      </div>
    </>
  );
}
