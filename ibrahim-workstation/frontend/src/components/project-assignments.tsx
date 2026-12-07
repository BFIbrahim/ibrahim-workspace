"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LoaderCircle, Search, UserPlus, UserRoundMinus } from "lucide-react";
import { sendCsrfRequest } from "@/lib/csrf-request";
import type { DeveloperListItem, ProjectAssignmentData } from "@/lib/developers";

type DeveloperOption = Pick<DeveloperListItem, "id" | "name" | "email">;

function isDeveloperOptionResult(value: unknown): value is { items: DeveloperOption[]; total: number } {
  return typeof value === "object" && value !== null &&
    "items" in value && Array.isArray(value.items) &&
    value.items.every(item =>
      typeof item === "object" && item !== null &&
      "id" in item && typeof item.id === "string" &&
      "name" in item && typeof item.name === "string" &&
      "email" in item && (typeof item.email === "string" || item.email === null)) &&
    "total" in value && typeof value.total === "number";
}

function dateLabel(value: string, timeZone: string) {
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone,
  }).format(new Date(value));
}

export function ProjectAssignments({
  projectId,
  archived,
  assignments,
  developers,
  developerCount,
  developerListAvailable,
  timeZone,
}: {
  projectId: string;
  archived: boolean;
  assignments: ProjectAssignmentData | null;
  developers: DeveloperListItem[];
  developerCount: number;
  developerListAvailable: boolean;
  timeZone: string;
}) {
  const router = useRouter();
  const [selectedDeveloper, setSelectedDeveloper] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [developerOptions, setDeveloperOptions] = useState<DeveloperOption[]>(developers);
  const [developerOptionsTotal, setDeveloperOptionsTotal] = useState(developerCount);
  const [developerSearch, setDeveloperSearch] = useState("");
  const [appliedDeveloperSearch, setAppliedDeveloperSearch] = useState("");
  const [searchBusy, setSearchBusy] = useState(false);
  const [searchError, setSearchError] = useState("");
  const activeIds = new Set(assignments?.active.map(item => item.developer.id) ?? []);
  const availableDevelopers = developerOptions.filter(developer => !activeIds.has(developer.id));

  async function searchDeveloperOptions(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (searchBusy) return;
    setSearchBusy(true);
    setSearchError("");
    try {
      const query = new URLSearchParams({
        search: developerSearch.trim(),
        status: "active",
        archived: "active",
        page: "1",
        pageSize: "50",
      });
      const response = await fetch(`/api/developers?${query}`, { cache: "no-store" });
      if (response.status === 401) throw new Error("Your session has expired. Sign in again to continue.");
      if (response.status === 403) throw new Error("You do not have permission to search developers.");
      if (response.status === 503) throw new Error("The developer service is unavailable. Try again in a moment.");
      if (!response.ok) throw new Error("Developer options could not be refreshed. Please try again.");
      const result: unknown = await response.json();
      if (!isDeveloperOptionResult(result)) throw new Error("The developer service returned invalid data. Refresh and try again.");
      setDeveloperOptions(result.items);
      setDeveloperOptionsTotal(result.total);
      setAppliedDeveloperSearch(developerSearch.trim());
      setSelectedDeveloper("");
    } catch (caught) {
      setSearchError(caught instanceof Error ? caught.message : "Developer options could not be refreshed. Please try again.");
    } finally {
      setSearchBusy(false);
    }
  }

  async function updateAssignment(path: string, method: "POST", body?: object, confirmation?: string) {
    if (busy) return;
    if (confirmation && !window.confirm(confirmation)) return;
    setBusy(path);
    setError("");
    try {
      const response = await sendCsrfRequest(path, method, body);
      if (!response.ok) {
        if (response.status === 401) throw new Error("Your session has expired. Sign in again to continue.");
        if (response.status === 403) throw new Error("You do not have permission to change assignments, or this request could not be verified.");
        if (response.status === 404) throw new Error("The project or developer is no longer available for assignment.");
        if (response.status === 409) throw new Error("This developer is already assigned to the project.");
        if (response.status === 503) throw new Error("The assignment service is unavailable. Try again in a moment.");
        throw new Error("The assignment could not be changed. Please try again.");
      }
      setSelectedDeveloper("");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The assignment could not be changed. Please try again.");
    } finally {
      setBusy("");
    }
  }

  return (
    <section className="mt-6 rounded-xl border bg-card p-5 shadow-sm sm:p-6">
      <div className="mb-5">
        <h2 className="text-base font-semibold">Current project assignment</h2>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">This is the current allocation, not a permanent project owner. Change it as daily work is reassigned; past changes remain in the history below.</p>
      </div>
      {archived ? <p className="rounded-lg bg-muted/70 px-4 py-3 text-sm text-muted-foreground">Restore this project before changing its assignments.</p> : (
        <>
          <form className="flex flex-col gap-2 sm:flex-row" onSubmit={event => void searchDeveloperOptions(event)}>
            <label className="sr-only" htmlFor="search-developers">Search active developers by name or email</label>
            <input autoComplete="off" className="min-w-0 flex-1 rounded-lg border bg-white px-3 py-2.5 text-sm" id="search-developers" maxLength={100} onChange={event => setDeveloperSearch(event.target.value)} placeholder="Search active developers by name or email" value={developerSearch} />
            <button className="inline-flex items-center justify-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-medium hover:bg-muted disabled:cursor-not-allowed disabled:opacity-60" disabled={searchBusy} type="submit">
              {searchBusy ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <Search aria-hidden="true" className="size-4" />} Search
            </button>
          </form>
          <p className="mt-2 text-xs text-muted-foreground" aria-live="polite">
            {appliedDeveloperSearch ? `Showing ${availableDevelopers.length} matching unassigned developers.` : `Showing up to ${developerOptions.length} of ${developerOptionsTotal} active developers. Search to find others.`}
          </p>
          {searchError && <p className="mt-2 text-sm text-red-700" role="alert">{searchError}</p>}
          <form className="mt-3 flex flex-col gap-3 sm:flex-row" onSubmit={event => {
            event.preventDefault();
            if (!selectedDeveloper) return;
            void updateAssignment(`/api/projects/${encodeURIComponent(projectId)}/assignments`, "POST", { developerId: selectedDeveloper });
          }}>
            <label className="sr-only" htmlFor="assign-developer">Choose a developer to assign</label>
            <select className="min-w-0 flex-1 rounded-lg border bg-white px-3 py-2.5 text-sm" disabled={Boolean(busy) || availableDevelopers.length === 0 || !developerListAvailable} id="assign-developer" onChange={event => setSelectedDeveloper(event.target.value)} value={selectedDeveloper}>
              <option value="">{availableDevelopers.length ? "Select an active developer" : appliedDeveloperSearch ? "No matching unassigned developers" : "No available active developers"}</option>
              {availableDevelopers.map(developer => <option key={developer.id} value={developer.id}>{developer.name}{developer.email ? ` · ${developer.email}` : ""}</option>)}
            </select>
            <button className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60" disabled={!selectedDeveloper || Boolean(busy)} type="submit">
              {busy ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <UserPlus aria-hidden="true" className="size-4" />} Assign developer
            </button>
          </form>
        </>
      )}
      {error && <p className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-800" role="alert">{error}</p>}
      {!developerListAvailable && <p className="mt-3 text-sm text-amber-800" role="status">Active developer options could not be loaded. Refresh before changing assignments.</p>}

      {!assignments ? (
        <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900" role="alert">Assignment data is temporarily unavailable.</p>
      ) : assignments.active.length === 0 ? (
        <p className="mt-4 rounded-lg bg-muted/70 px-4 py-3 text-sm text-muted-foreground">No developers are currently assigned.</p>
      ) : (
        <ul className="mt-4 divide-y rounded-lg border">
          {assignments.active.map(item => (
            <li className="flex items-center justify-between gap-3 px-4 py-3" key={item.id}>
              <span className="min-w-0"><span className="block truncate text-sm font-medium">{item.developer.name}</span>{item.developer.email && <span className="block truncate text-xs text-muted-foreground">{item.developer.email}</span>}</span>
              {!archived && <button aria-label={`Unassign ${item.developer.name}`} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-medium hover:bg-muted disabled:opacity-60" disabled={Boolean(busy)} onClick={() => void updateAssignment(
                `/api/projects/${encodeURIComponent(projectId)}/assignments/${encodeURIComponent(item.developer.id)}/unassign`,
                "POST",
                undefined,
                `Remove ${item.developer.name} from the current project assignment? The assignment history will be preserved.`,
              )} type="button">{busy.includes(item.developer.id) ? <LoaderCircle aria-hidden="true" className="size-3.5 animate-spin" /> : <UserRoundMinus aria-hidden="true" className="size-3.5" />} Unassign</button>}
            </li>
          ))}
        </ul>
      )}

      <div className="mt-6 border-t pt-5">
        <h3 className="text-sm font-semibold">Assignment history</h3>
        {!assignments || assignments.history.items.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">No assignment changes recorded yet.</p>
        ) : (
          <ol className="mt-3 divide-y">
            {assignments.history.items.map(item => (
              <li className="py-3 first:pt-1 last:pb-1" key={item.id}>
                <p className="text-sm"><span className="font-medium">{item.assignment.developer.name}</span> {item.kind === "ASSIGNED" ? "assigned" : "unassigned"}</p>
                <p className="mt-1 text-xs text-muted-foreground">{item.actor.name} · {dateLabel(item.occurredAt, timeZone)}</p>
              </li>
            ))}
          </ol>
        )}
        {assignments && assignments.history.total > assignments.history.pageSize && <nav aria-label="Assignment history pages" className="mt-3 flex items-center justify-between border-t pt-3">
          <Link aria-disabled={assignments.history.page <= 1} className={`rounded-lg border px-3 py-2 text-xs ${assignments.history.page <= 1 ? "pointer-events-none opacity-50" : "hover:bg-muted"}`} href={`/dashboard/projects/${encodeURIComponent(projectId)}?assignmentPage=${Math.max(1, assignments.history.page - 1)}`}>Previous</Link>
          <span className="text-xs text-muted-foreground">Page {assignments.history.page} of {Math.ceil(assignments.history.total / assignments.history.pageSize)}</span>
          <Link aria-disabled={assignments.history.page >= Math.ceil(assignments.history.total / assignments.history.pageSize)} className={`rounded-lg border px-3 py-2 text-xs ${assignments.history.page >= Math.ceil(assignments.history.total / assignments.history.pageSize) ? "pointer-events-none opacity-50" : "hover:bg-muted"}`} href={`/dashboard/projects/${encodeURIComponent(projectId)}?assignmentPage=${assignments.history.page + 1}`}>Next</Link>
        </nav>}
      </div>
      {developerListAvailable && developerOptionsTotal === 0 && <p className="mt-4 text-xs text-muted-foreground">Create a developer profile before assigning this project. <Link className="font-semibold text-primary underline underline-offset-4" href="/dashboard/developers/new">Add developer</Link></p>}
    </section>
  );
}
