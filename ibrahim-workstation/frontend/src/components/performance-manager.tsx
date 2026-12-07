"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, ChevronDown, ChevronUp, History, LoaderCircle, Pencil, Plus, Star } from "lucide-react";
import { sendCsrfRequest } from "@/lib/csrf-request";
import type {
  PerformanceItem,
  PerformanceList,
  PerformanceOptions,
  PerformanceRevision,
} from "@/lib/performance";

const fieldClass = "mt-1.5 w-full rounded-lg border bg-white px-3 py-2.5 text-sm font-normal";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isOptions(value: unknown): value is PerformanceOptions {
  return isRecord(value) &&
    typeof value.evaluationDate === "string" &&
    Array.isArray(value.developers) &&
    value.developers.every(developer =>
      isRecord(developer) &&
      typeof developer.id === "string" &&
      typeof developer.name === "string" &&
      typeof developer.generalEvidence === "boolean" &&
      Array.isArray(developer.projects) &&
      developer.projects.every(project =>
        isRecord(project) && typeof project.id === "string" && typeof project.name === "string",
      ),
    );
}

function isRevision(value: unknown): value is PerformanceRevision {
  return isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.revisionNumber === "number" &&
    isRecord(value.snapshot) &&
    typeof value.snapshot.evaluationDate === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value.snapshot.evaluationDate) &&
    typeof value.snapshot.overallObservation === "string" &&
    typeof value.createdAt === "string" &&
    isRecord(value.changedBy) &&
    typeof value.changedBy.id === "string" &&
    typeof value.changedBy.name === "string";
}

function dateLabel(value: string) {
  return new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" })
    .format(new Date(`${value.slice(0, 10)}T00:00:00.000Z`));
}

function errorMessage(status: number) {
  if (status === 400) return "Check the date, selected work evidence, and evaluation fields.";
  if (status === 401) return "Your session has expired. Sign in again to continue.";
  if (status === 403) return "Only administrators and managers can manage performance evaluations.";
  if (status === 404) return "This evaluation is no longer available. Refresh and try again.";
  if (status === 409) return "The selected developer did not have eligible recorded work on that date, or the project excludes feedback.";
  if (status === 503) return "The performance service is unavailable. Try again in a moment.";
  return "The evaluation could not be saved. Please try again.";
}

function nullableValue(formData: FormData, key: string) {
  const value = String(formData.get(key) ?? "").trim();
  return value || null;
}

function EvaluationForm({
  initial,
  initialOptions,
  today,
  busy,
  onSave,
  onCancel,
}: {
  initial: PerformanceItem | null;
  initialOptions: PerformanceOptions | null;
  today: string;
  busy: boolean;
  onSave: (id: string | null, body: object) => Promise<boolean>;
  onCancel: () => void;
}) {
  const [evaluationDate, setEvaluationDate] = useState(initial?.evaluationDate.slice(0, 10) ?? today);
  const [options, setOptions] = useState(initialOptions);
  const [optionsLoading, setOptionsLoading] = useState(false);
  const [optionsError, setOptionsError] = useState("");
  const [developerId, setDeveloperId] = useState(initial?.developer.id ?? "");
  const [projectSelection, setProjectSelection] = useState(initial?.project?.id ?? "general");
  const selectedDeveloper = options?.developers.find(person => person.id === developerId);

  async function changeDate(value: string) {
    setEvaluationDate(value);
    setOptions(null);
    setDeveloperId("");
    setProjectSelection("");
    setOptionsError("");
    setOptionsLoading(true);
    try {
      const response = await fetch(`/api/performance/options?date=${encodeURIComponent(value)}`, { cache: "no-store" });
      if (!response.ok) throw new Error(errorMessage(response.status));
      const result: unknown = await response.json();
      if (!isOptions(result)) throw new Error("The recorded work options could not be verified. Reload and try again.");
      setOptions(result);
    } catch (caught) {
      setOptionsError(caught instanceof Error ? caught.message : "The recorded work options could not be loaded.");
    } finally {
      setOptionsLoading(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const ratingValue = String(formData.get("rating") ?? "");
    const projectValue = String(formData.get("projectId") ?? "");
    const body = {
      developerId: String(formData.get("developerId") ?? ""),
      projectId: projectValue === "general" ? null : projectValue,
      evaluationDate,
      goodPoints: nullableValue(formData, "goodPoints"),
      improvementAreas: nullableValue(formData, "improvementAreas"),
      workQuality: nullableValue(formData, "workQuality"),
      communicationQuality: nullableValue(formData, "communicationQuality"),
      taskCompletion: nullableValue(formData, "taskCompletion"),
      overallObservation: String(formData.get("overallObservation") ?? "").trim(),
      rating: ratingValue ? Number(ratingValue) : (initial ? null : undefined),
    };
    const saved = await onSave(initial?.id ?? null, body);
    if (saved) onCancel();
  }

  return (
    <form className="space-y-5 rounded-xl border border-primary/20 bg-primary/[0.025] p-5 sm:p-6" onSubmit={submit}>
      <div>
        <h2 className="text-base font-semibold">{initial ? "Correct evaluation" : "Add developer evaluation"}</h2>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">Choose a developer and project with recorded assignment or task evidence for this exact workday. Written observations are primary; ratings are optional and manual.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <label className="text-xs font-medium">Work date
          <input className={fieldClass} max={today} name="evaluationDate" onChange={event => void changeDate(event.currentTarget.value)} required type="date" value={evaluationDate} />
        </label>
        <label className="text-xs font-medium">Developer
          <select className={fieldClass} disabled={optionsLoading || !options?.developers.length} name="developerId" onChange={event => {
            const nextId = event.currentTarget.value;
            const nextDeveloper = options?.developers.find(person => person.id === nextId);
            setDeveloperId(nextId);
            setProjectSelection(nextDeveloper?.projects[0]?.id ?? (nextDeveloper?.generalEvidence ? "general" : ""));
          }} required value={developerId}>
            <option value="">Select a developer</option>
            {options?.developers.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}
          </select>
        </label>
        <label className="text-xs font-medium">Recorded work
          <select className={fieldClass} disabled={!selectedDeveloper} name="projectId" required value={projectSelection} onChange={event => setProjectSelection(event.currentTarget.value)}>
            <option value="">Select recorded work</option>
            {selectedDeveloper?.projects.map(project => <option key={project.id} value={project.id}>{project.name}</option>)}
            {selectedDeveloper?.generalEvidence && <option value="general">Personal task (no project)</option>}
          </select>
        </label>
      </div>
      {optionsLoading && <p className="text-xs text-muted-foreground">Loading recorded assignments and tasks…</p>}
      {optionsError && <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800" role="alert">{optionsError}</p>}
      {!options && !optionsLoading && !optionsError && <p className="rounded-lg bg-muted/60 px-3 py-3 text-xs leading-5 text-muted-foreground">Eligible work evidence could not be loaded. Choose the date again or reload this page.</p>}
      {options && options.developers.length === 0 && !optionsLoading && <p className="rounded-lg bg-muted/60 px-3 py-3 text-xs leading-5 text-muted-foreground">No eligible developer/project assignment or developer-linked task was recorded for this date. This prevents attributing feedback using today&apos;s allocation alone.</p>}

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-xs font-medium">Good points
          <textarea className={fieldClass} defaultValue={initial?.goodPoints ?? ""} maxLength={5000} name="goodPoints" rows={3} />
        </label>
        <label className="text-xs font-medium">Areas to improve
          <textarea className={fieldClass} defaultValue={initial?.improvementAreas ?? ""} maxLength={5000} name="improvementAreas" rows={3} />
        </label>
        <label className="text-xs font-medium">Work quality
          <textarea className={fieldClass} defaultValue={initial?.workQuality ?? ""} maxLength={5000} name="workQuality" rows={3} />
        </label>
        <label className="text-xs font-medium">Communication quality
          <textarea className={fieldClass} defaultValue={initial?.communicationQuality ?? ""} maxLength={5000} name="communicationQuality" rows={3} />
        </label>
        <label className="text-xs font-medium">Task completion
          <textarea className={fieldClass} defaultValue={initial?.taskCompletion ?? ""} maxLength={5000} name="taskCompletion" rows={3} />
        </label>
        <label className="text-xs font-medium">Optional manual rating
          <select className={fieldClass} defaultValue={initial?.rating?.toString() ?? ""} name="rating">
            <option value="">No rating</option>
            {[1, 2, 3, 4, 5].map(value => <option key={value} value={value}>{value} / 5</option>)}
          </select>
        </label>
        <label className="text-xs font-medium sm:col-span-2">Overall written observation
          <textarea className={fieldClass} defaultValue={initial?.overallObservation ?? ""} maxLength={10000} minLength={1} name="overallObservation" required rows={4} />
        </label>
      </div>
      <div className="flex flex-wrap justify-end gap-3">
        <button className="rounded-lg border bg-white px-4 py-2.5 text-sm font-medium hover:bg-muted" disabled={busy} onClick={onCancel} type="button">Cancel</button>
        <button className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60" disabled={busy || optionsLoading || !selectedDeveloper || !projectSelection} type="submit">
          {busy ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <Plus aria-hidden="true" className="size-4" />}
          {busy ? "Saving…" : initial ? "Save correction" : "Save evaluation"}
        </button>
      </div>
    </form>
  );
}

function observationRows(evaluation: PerformanceItem) {
  return [
    ["Good points", evaluation.goodPoints],
    ["Areas to improve", evaluation.improvementAreas],
    ["Work quality", evaluation.workQuality],
    ["Communication quality", evaluation.communicationQuality],
    ["Task completion", evaluation.taskCompletion],
  ].filter((entry): entry is [string, string] => typeof entry[1] === "string" && entry[1].length > 0);
}

export function PerformanceManager({
  data,
  initialOptions,
  month,
  page,
  selectedDeveloperId,
  today,
}: {
  data: PerformanceList;
  initialOptions: PerformanceOptions | null;
  month: string;
  page: number;
  selectedDeveloperId: string;
  today: string;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState<PerformanceItem | null>(null);
  const [creating, setCreating] = useState(false);
  const [editOptions, setEditOptions] = useState<PerformanceOptions | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [openRevisions, setOpenRevisions] = useState("");
  const [revisions, setRevisions] = useState<Record<string, PerformanceRevision[]>>({});

  async function save(id: string | null, body: object) {
    if (busy) return false;
    setBusy(true);
    setError("");
    try {
      const response = await sendCsrfRequest(
        id ? `/api/performance/${encodeURIComponent(id)}` : "/api/performance",
        id ? "PATCH" : "POST",
        body,
      );
      if (!response.ok) throw new Error(errorMessage(response.status));
      setEditing(null);
      setCreating(false);
      router.refresh();
      return true;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The evaluation could not be saved. Please try again.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function openCorrection(evaluation: PerformanceItem) {
    setError("");
    try {
      const response = await fetch(`/api/performance/options?date=${encodeURIComponent(evaluation.evaluationDate.slice(0, 10))}`, { cache: "no-store" });
      if (!response.ok) throw new Error(errorMessage(response.status));
      const result: unknown = await response.json();
      if (!isOptions(result)) throw new Error("Recorded work options could not be verified. Reload and try again.");
      setEditOptions(result);
      setEditing(evaluation);
      setCreating(false);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Recorded work options could not be loaded.");
    }
  }

  async function toggleRevisions(id: string) {
    if (openRevisions === id) {
      setOpenRevisions("");
      return;
    }
    setError("");
    try {
      const response = await fetch(`/api/performance/${encodeURIComponent(id)}/revisions`, { cache: "no-store" });
      if (!response.ok) throw new Error(errorMessage(response.status));
      const result: unknown = await response.json();
      if (!Array.isArray(result) || !result.every(isRevision)) throw new Error("Evaluation history could not be verified.");
      setRevisions(current => ({ ...current, [id]: result }));
      setOpenRevisions(id);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Evaluation history could not be loaded.");
    }
  }

  function closeForm() {
    setEditing(null);
    setCreating(false);
    setEditOptions(null);
  }

  const pageCount = Math.max(1, Math.ceil(data.total / data.pageSize));
  const currentQuery = `month=${encodeURIComponent(month)}${selectedDeveloperId ? `&developerId=${encodeURIComponent(selectedDeveloperId)}` : ""}`;

  return (
    <div>
      <section className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-medium text-primary">Evidence-based, written feedback</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">Developer Performance</h1>
          <p className="mt-2 max-w-3xl text-sm text-muted-foreground">Review dated work observations and optional manual ratings. No performance score is calculated; excluded projects stay out of these records and reports.</p>
        </div>
        {!creating && !editing && <button className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90" onClick={() => {
          setCreating(true);
          setEditing(null);
          setEditOptions(null);
        }} type="button"><Plus aria-hidden="true" className="size-4" /> Add evaluation</button>}
      </section>

      {error && <p className="mb-5 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert"><AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />{error}</p>}

      {creating && <div className="mb-6"><EvaluationForm initial={null} initialOptions={initialOptions} onCancel={closeForm} onSave={save} today={today} busy={busy} /></div>}

      <form action="/dashboard/performance" className="mb-5 flex flex-wrap items-end gap-3 rounded-xl border bg-card p-4" method="get">
        <label className="text-xs font-medium">Month
          <input className="mt-1.5 block rounded-lg border bg-white px-3 py-2 text-sm" defaultValue={month} max={today.slice(0, 7)} name="month" type="month" />
        </label>
        <label className="text-xs font-medium">Developer
          <select className="mt-1.5 block min-w-48 rounded-lg border bg-white px-3 py-2 text-sm" defaultValue={selectedDeveloperId} name="developerId">
            <option value="">All developers</option>
            {data.developers.map(developer => <option key={developer.id} value={developer.id}>{developer.name}</option>)}
          </select>
        </label>
        <button className="rounded-lg border bg-white px-4 py-2 text-sm font-semibold hover:bg-muted" type="submit">Filter</button>
        <span className="ml-auto text-xs text-muted-foreground">{data.total} {data.total === 1 ? "evaluation" : "evaluations"}</span>
      </form>

      <section className="space-y-4">
        {data.items.length === 0 ? (
          <div className="rounded-xl border bg-card px-5 py-10 text-center">
            <Star aria-hidden="true" className="mx-auto size-6 text-muted-foreground" />
            <h2 className="mt-3 text-sm font-semibold">No evaluations for this month</h2>
            <p className="mt-1 text-sm text-muted-foreground">Choose another month or add feedback based on a recorded workday.</p>
          </div>
        ) : data.items.map(evaluation => (
          <article className="rounded-xl border bg-card p-5 shadow-sm sm:p-6" key={evaluation.id}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold">{evaluation.developer.name}</h2>
                <p className="mt-1 text-xs text-muted-foreground">{dateLabel(evaluation.evaluationDate)} · {evaluation.project?.name ?? "Personal task"} · Recorded by {evaluation.evaluator.name}</p>
              </div>
              <div className="flex items-center gap-2">
                {evaluation.rating !== null && <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800">Manual rating {evaluation.rating}/5</span>}
                <button aria-label={`Correct evaluation for ${evaluation.developer.name}`} className="rounded-lg border p-2 text-muted-foreground hover:bg-muted hover:text-foreground" disabled={busy} onClick={() => void openCorrection(evaluation)} type="button"><Pencil aria-hidden="true" className="size-4" /></button>
              </div>
            </div>
            <p className="mt-4 whitespace-pre-wrap text-sm leading-6">{evaluation.overallObservation}</p>
            {observationRows(evaluation).length > 0 && <dl className="mt-4 grid gap-3 border-t pt-4 sm:grid-cols-2">
              {observationRows(evaluation).map(([label, value]) => <div key={label}><dt className="text-xs font-semibold">{label}</dt><dd className="mt-1 whitespace-pre-wrap text-sm leading-5 text-muted-foreground">{value}</dd></div>)}
            </dl>}
            <div className="mt-4 border-t pt-3">
              <button className="inline-flex items-center gap-2 text-xs font-medium text-muted-foreground hover:text-foreground" onClick={() => void toggleRevisions(evaluation.id)} type="button">
                <History aria-hidden="true" className="size-3.5" />
                {evaluation._count.revisions ? `${evaluation._count.revisions} saved correction${evaluation._count.revisions === 1 ? "" : "s"}` : "Correction history"}
                {openRevisions === evaluation.id ? <ChevronUp aria-hidden="true" className="size-3.5" /> : <ChevronDown aria-hidden="true" className="size-3.5" />}
              </button>
              {openRevisions === evaluation.id && <ol className="mt-3 space-y-3">
                {(revisions[evaluation.id] ?? []).length === 0 ? <li className="text-xs text-muted-foreground">No corrections have been made.</li> : (revisions[evaluation.id] ?? []).map(revision => (
                  <li className="rounded-lg bg-muted/50 p-3" key={revision.id}>
                    <p className="text-xs font-semibold">Version {revision.revisionNumber} · {dateLabel(String(revision.snapshot.evaluationDate ?? ""))} · corrected by {revision.changedBy.name}</p>
                    <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{String(revision.snapshot.overallObservation ?? "")}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{typeof revision.snapshot.rating === "number" ? `Manual rating ${revision.snapshot.rating}/5` : "No manual rating"}</p>
                  </li>
                ))}
              </ol>}
            </div>
          </article>
        ))}
      </section>

      {pageCount > 1 && <nav aria-label="Performance evaluation pages" className="mt-5 flex items-center justify-between border-t pt-4">
        <Link aria-disabled={page <= 1} className={`rounded-lg border px-3 py-2 text-sm ${page <= 1 ? "pointer-events-none opacity-50" : "hover:bg-muted"}`} href={`/dashboard/performance?${currentQuery}&page=${Math.max(1, page - 1)}`}>Previous</Link>
        <span className="text-xs text-muted-foreground">Page {page} of {pageCount}</span>
        <Link aria-disabled={page >= pageCount} className={`rounded-lg border px-3 py-2 text-sm ${page >= pageCount ? "pointer-events-none opacity-50" : "hover:bg-muted"}`} href={`/dashboard/performance?${currentQuery}&page=${Math.min(pageCount, page + 1)}`}>Next</Link>
      </nav>}

      {editing && editOptions && <div className="fixed inset-0 z-40 overflow-y-auto bg-slate-950/40 p-4 sm:p-8">
        <div className="mx-auto mt-8 max-w-4xl rounded-2xl bg-background p-4 shadow-xl sm:p-6">
          <EvaluationForm initial={editing} initialOptions={editOptions} onCancel={closeForm} onSave={save} today={today} busy={busy} />
        </div>
      </div>}
    </div>
  );
}
