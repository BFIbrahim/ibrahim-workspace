import { BriefcaseBusiness, Plus, Search } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { ProjectDataResult, ProjectListData } from "@/lib/projects";
import { getProjects } from "@/lib/projects";

type SearchParameters = Record<string, string | string[] | undefined>;

function single(value: string | string[] | undefined) {
  return typeof value === "string" ? value : "";
}

function selected(value: string, allowed: readonly string[]) {
  return allowed.includes(value) ? value : "";
}

function boundedPage(value: string) {
  const page = Number(value || "1");
  return Number.isInteger(page) && page >= 1 && page <= 1000 ? page : 1;
}

function humanize(value: string) {
  return value.toLowerCase().replaceAll("_", " ");
}

function dateLabel(value: string | null) {
  if (!value) return "No deadline";
  return new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" })
    .format(new Date(`${value.slice(0, 10)}T00:00:00.000Z`));
}

function loadFailure(result: Exclude<ProjectDataResult<ProjectListData>, { kind: "ok" }>) {
  if (result.kind === "unauthenticated") redirect("/login");
  if (result.kind === "forbidden") {
    return <section className="rounded-xl border bg-card p-6"><h2 className="font-semibold">Access unavailable</h2><p className="mt-2 text-sm text-muted-foreground">Project management is available to administrators and managers.</p></section>;
  }
  return <section className="rounded-xl border border-amber-200 bg-amber-50 p-6" role="alert"><h2 className="font-semibold text-amber-950">Projects could not be loaded</h2><p className="mt-2 text-sm text-amber-900">The project service is temporarily unavailable. Please try again later.</p></section>;
}

export default async function ProjectsPage({ searchParams }: { searchParams: Promise<SearchParameters> }) {
  const params = await searchParams;
  const filters = {
    search: single(params.search).slice(0, 100),
    status: selected(single(params.status), ["NOT_STARTED", "IN_PROGRESS", "ON_HOLD", "COMPLETED", "CANCELLED"]),
    priority: selected(single(params.priority), ["LOW", "MEDIUM", "HIGH", "URGENT"]),
    clientStatus: selected(single(params.clientStatus), ["NO_ACTION_REQUIRED", "AWAITING_CLIENT", "ACTION_REQUIRED", "RESOLVED"]),
    archived: selected(single(params.archived), ["active", "archived", "all"]) || "active",
    page: String(boundedPage(single(params.page))),
    pageSize: "20",
  };
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) if (value) query.set(key, value);
  const result = await getProjects(query.toString());
  if (result.kind !== "ok") return loadFailure(result);

  const { items, total, page, pageSize } = result.data;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const pageUrl = (nextPage: number) => {
    const next = new URLSearchParams(query);
    next.set("page", String(nextPage));
    return `/dashboard/projects?${next.toString()}`;
  };
  if (page > pages) redirect(pageUrl(pages));

  return (
    <>
      <section className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-medium text-primary">Workspace</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">Projects</h1>
          <p className="mt-2 text-sm text-muted-foreground">Manage project details, status, client needs, and activity history.</p>
        </div>
        <Link className="inline-flex items-center justify-center gap-2 self-start rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 sm:self-auto" href="/dashboard/projects/new">
          <Plus aria-hidden="true" className="size-4" /> New project
        </Link>
      </section>

      <form className="mb-5 rounded-xl border bg-card p-4 sm:p-5" method="get">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <label className="sm:col-span-2 xl:col-span-1">
            <span className="sr-only">Search projects and clients</span>
            <span className="relative block"><Search aria-hidden="true" className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><input className="w-full rounded-lg border bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-primary/10" defaultValue={filters.search} maxLength={100} name="search" placeholder="Search projects or clients" /></span>
          </label>
          <label>
            <span className="sr-only">Filter by project status</span>
            <select className="w-full rounded-lg border bg-white px-3 py-2.5 text-sm" defaultValue={filters.status} name="status">
              <option value="">All statuses</option><option value="NOT_STARTED">Not started</option><option value="IN_PROGRESS">In progress</option><option value="ON_HOLD">On hold</option><option value="COMPLETED">Completed</option><option value="CANCELLED">Cancelled</option>
            </select>
          </label>
          <label>
            <span className="sr-only">Filter by priority</span>
            <select className="w-full rounded-lg border bg-white px-3 py-2.5 text-sm" defaultValue={filters.priority} name="priority">
              <option value="">All priorities</option><option value="LOW">Low</option><option value="MEDIUM">Medium</option><option value="HIGH">High</option><option value="URGENT">Urgent</option>
            </select>
          </label>
          <label>
            <span className="sr-only">Filter by client status</span>
            <select className="w-full rounded-lg border bg-white px-3 py-2.5 text-sm" defaultValue={filters.clientStatus} name="clientStatus">
              <option value="">All client statuses</option><option value="NO_ACTION_REQUIRED">No action required</option><option value="AWAITING_CLIENT">Awaiting client</option><option value="ACTION_REQUIRED">Action required</option><option value="RESOLVED">Resolved</option>
            </select>
          </label>
          <label>
            <span className="sr-only">Choose active or archived projects</span>
            <select className="w-full rounded-lg border bg-white px-3 py-2.5 text-sm" defaultValue={filters.archived} name="archived">
              <option value="active">Active projects</option><option value="archived">Archived projects</option><option value="all">All projects</option>
            </select>
          </label>
        </div>
        <div className="mt-3 flex justify-end gap-2">
          <Link className="rounded-lg border px-3.5 py-2 text-sm font-medium hover:bg-muted" href="/dashboard/projects">Clear</Link>
          <button className="rounded-lg border border-primary/20 bg-primary/5 px-3.5 py-2 text-sm font-semibold text-primary hover:bg-primary/10" type="submit">Apply filters</button>
        </div>
      </form>

      <section aria-label="Project results" className="overflow-hidden rounded-xl border bg-card">
        <div className="flex items-center justify-between border-b px-4 py-3 sm:px-5">
          <p className="text-sm font-medium">{total.toLocaleString("en-US")} {total === 1 ? "project" : "projects"}</p>
          <p className="text-xs text-muted-foreground">Page {page} of {pages}</p>
        </div>
        {items.length === 0 ? (
          <div className="grid justify-items-center px-6 py-14 text-center">
            <span className="grid size-12 place-items-center rounded-xl bg-primary/10 text-primary"><BriefcaseBusiness aria-hidden="true" className="size-5" /></span>
            <h2 className="mt-4 font-semibold">No projects found</h2>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">{filters.search || filters.status || filters.priority || filters.clientStatus || filters.archived !== "active" ? "Try changing the filters, or create a new project." : "Create your first project to start tracking its details and activity."}</p>
            <Link className="mt-4 text-sm font-semibold text-primary underline underline-offset-4" href="/dashboard/projects/new">Create a project</Link>
          </div>
        ) : (
          <div className="divide-y">
            {items.map(project => (
              <Link className="block px-4 py-4 transition hover:bg-muted/50 sm:px-5" href={`/dashboard/projects/${encodeURIComponent(project.id)}`} key={project.id}>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="truncate text-sm font-semibold">{project.name}</h2>
                      <span className="rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-medium capitalize text-primary">{humanize(project.status)}</span>
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">{project.clientName} · {humanize(project.priority)} priority · {humanize(project.clientStatus)}</p>
                  </div>
                  <div className="flex items-center gap-4 sm:w-56">
                    <div className="min-w-0 flex-1">
                      <div className="mb-1.5 flex justify-between text-xs"><span className="text-muted-foreground">Progress</span><span className="font-medium">{project.progress}%</span></div>
                      <div aria-label={`${project.progress}% complete`} className="h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${project.progress}%` }} /></div>
                    </div>
                    <span className="w-24 shrink-0 text-right text-xs text-muted-foreground">{dateLabel(project.deadline)}</span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
        {pages > 1 && <nav aria-label="Project pages" className="flex items-center justify-between border-t px-4 py-3 sm:px-5">
          <Link aria-disabled={page <= 1} className={`rounded-lg border px-3 py-2 text-sm ${page <= 1 ? "pointer-events-none opacity-50" : "hover:bg-muted"}`} href={pageUrl(Math.max(1, page - 1))}>Previous</Link>
          <span className="text-xs text-muted-foreground">{(page - 1) * pageSize + 1}–{Math.min(page * pageSize, total)} of {total}</span>
          <Link aria-disabled={page >= pages} className={`rounded-lg border px-3 py-2 text-sm ${page >= pages ? "pointer-events-none opacity-50" : "hover:bg-muted"}`} href={pageUrl(Math.min(pages, page + 1))}>Next</Link>
        </nav>}
      </section>
    </>
  );
}
