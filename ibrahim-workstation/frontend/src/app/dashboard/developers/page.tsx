import { Plus, Search, UsersRound } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { DeveloperDataResult, DeveloperListData } from "@/lib/developers";
import { getDevelopers } from "@/lib/developers";

type SearchParameters = Record<string, string | string[] | undefined>;

function single(value: string | string[] | undefined) {
  return typeof value === "string" ? value : "";
}

function valid(value: string, choices: readonly string[], fallback: string) {
  return choices.includes(value) ? value : fallback;
}

function boundedPage(value: string) {
  const page = Number(value || "1");
  return Number.isInteger(page) && page >= 1 && page <= 1000 ? page : 1;
}

function loadFailure(result: Exclude<DeveloperDataResult<DeveloperListData>, { kind: "ok" }>) {
  if (result.kind === "unauthenticated") redirect("/login");
  if (result.kind === "forbidden") {
    return <section className="rounded-xl border bg-card p-6"><h2 className="font-semibold">Access unavailable</h2><p className="mt-2 text-sm text-muted-foreground">Developer management is available to administrators and managers.</p></section>;
  }
  return <section className="rounded-xl border border-amber-200 bg-amber-50 p-6" role="alert"><h2 className="font-semibold text-amber-950">Developers could not be loaded</h2><p className="mt-2 text-sm text-amber-900">The developer service is temporarily unavailable. Please try again later.</p></section>;
}

export default async function DevelopersPage({ searchParams }: { searchParams: Promise<SearchParameters> }) {
  const params = await searchParams;
  const filters = {
    search: single(params.search).slice(0, 100),
    status: valid(single(params.status), ["active", "inactive", "all"], "active"),
    archived: valid(single(params.archived), ["active", "archived", "all"], "active"),
    page: String(boundedPage(single(params.page))),
  };
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...filters, pageSize: "20" })) if (value) query.set(key, value);
  const result = await getDevelopers(query.toString());
  if (result.kind !== "ok") return loadFailure(result);

  const { items, total, page, pageSize } = result.data;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const pageUrl = (nextPage: number) => {
    const next = new URLSearchParams(query);
    next.set("page", String(nextPage));
    return `/dashboard/developers?${next.toString()}`;
  };
  if (page > pages) redirect(pageUrl(pages));

  return (
    <>
      <section className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-medium text-primary">Workspace</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">Developers</h1>
          <p className="mt-2 text-sm text-muted-foreground">Manage developer profiles and see current project allocations and recorded work.</p>
        </div>
        <Link className="inline-flex items-center justify-center gap-2 self-start rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 sm:self-auto" href="/dashboard/developers/new">
          <Plus aria-hidden="true" className="size-4" /> Add developer
        </Link>
      </section>

      <form className="mb-5 rounded-xl border bg-card p-4 sm:p-5" method="get">
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_200px_200px_auto]">
          <label>
            <span className="sr-only">Search developer name or email</span>
            <span className="relative block"><Search aria-hidden="true" className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><input className="w-full rounded-lg border bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-primary/10" defaultValue={filters.search} maxLength={100} name="search" placeholder="Search name or email" /></span>
          </label>
          <label>
            <span className="sr-only">Filter by active status</span>
            <select className="w-full rounded-lg border bg-white px-3 py-2.5 text-sm" defaultValue={filters.status} name="status"><option value="active">Active developers</option><option value="inactive">Inactive developers</option><option value="all">All statuses</option></select>
          </label>
          <label>
            <span className="sr-only">Filter archived profiles</span>
            <select className="w-full rounded-lg border bg-white px-3 py-2.5 text-sm" defaultValue={filters.archived} name="archived"><option value="active">Not archived</option><option value="archived">Archived</option><option value="all">All archive states</option></select>
          </label>
          <button className="rounded-lg border border-primary/20 bg-primary/5 px-4 py-2 text-sm font-semibold text-primary hover:bg-primary/10" type="submit">Apply</button>
        </div>
      </form>

      <section aria-label="Developer results" className="overflow-hidden rounded-xl border bg-card">
        <div className="flex items-center justify-between border-b px-4 py-3 sm:px-5">
          <p className="text-sm font-medium">{total.toLocaleString("en-US")} {total === 1 ? "developer" : "developers"}</p>
          <p className="text-xs text-muted-foreground">Page {page} of {pages}</p>
        </div>
        {items.length === 0 ? (
          <div className="grid justify-items-center px-6 py-14 text-center">
            <span className="grid size-12 place-items-center rounded-xl bg-primary/10 text-primary"><UsersRound aria-hidden="true" className="size-5" /></span>
            <h2 className="mt-4 font-semibold">No developers found</h2>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">{filters.search || filters.status !== "active" || filters.archived !== "active" ? "Try changing the filters, or add a developer profile." : "Add your first real developer profile to begin assigning projects."}</p>
            <Link className="mt-4 text-sm font-semibold text-primary underline underline-offset-4" href="/dashboard/developers/new">Add developer</Link>
          </div>
        ) : (
          <div className="divide-y">
            {items.map(developer => (
              <Link className="block px-4 py-4 transition hover:bg-muted/50 sm:px-5" href={`/dashboard/developers/${encodeURIComponent(developer.id)}`} key={developer.id}>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="truncate text-sm font-semibold">{developer.name}</h2>
                      {!developer.isActive && <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-800">Inactive</span>}
                      {developer.archivedAt && <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-700">Archived</span>}
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">{developer.email || "No email provided"}</p>
                  </div>
                  <div className="flex gap-4 text-xs text-muted-foreground sm:text-right">
                    <span>{developer._count.assignments} current {developer._count.assignments === 1 ? "project" : "projects"}</span>
                    <span>{developer._count.tasks} recorded {developer._count.tasks === 1 ? "task" : "tasks"}</span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
        {pages > 1 && <nav aria-label="Developer pages" className="flex items-center justify-between border-t px-4 py-3 sm:px-5">
          <Link aria-disabled={page <= 1} className={`rounded-lg border px-3 py-2 text-sm ${page <= 1 ? "pointer-events-none opacity-50" : "hover:bg-muted"}`} href={pageUrl(Math.max(1, page - 1))}>Previous</Link>
          <span className="text-xs text-muted-foreground">{(page - 1) * pageSize + 1}–{Math.min(page * pageSize, total)} of {total}</span>
          <Link aria-disabled={page >= pages} className={`rounded-lg border px-3 py-2 text-sm ${page >= pages ? "pointer-events-none opacity-50" : "hover:bg-muted"}`} href={pageUrl(Math.min(pages, page + 1))}>Next</Link>
        </nav>}
      </section>
    </>
  );
}
