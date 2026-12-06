"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, CalendarDays, CheckCircle2, CircleDashed, Clock3, LoaderCircle, Plus } from "lucide-react";
import { sendCsrfRequest } from "@/lib/csrf-request";
import type { CarryForwardCandidate, DailyTask, DailyWorkData } from "@/lib/daily-work";

const taskStatuses = [
  ["NOT_STARTED", "To do"],
  ["IN_PROGRESS", "In progress"],
  ["BLOCKED", "Blocked"],
  ["COMPLETED", "Done"],
] as const;

function dayLabel(value: string) {
  return new Intl.DateTimeFormat("en-US", { dateStyle: "full", timeZone: "UTC" })
    .format(new Date(`${value}T00:00:00.000Z`));
}

function timeLabel(value: string, timeZone: string) {
  return new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone })
    .format(new Date(value));
}

function shiftDate(value: string, offset: number) {
  const date = new Date(`${value}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

function statusLabel(status: string) {
  return taskStatuses.find(([value]) => value === status)?.[1] ?? status;
}

function responseError(status: number) {
  if (status === 400) return "Some information is invalid. Check the fields and try again.";
  if (status === 401) return "Your session has expired. Sign in again to continue.";
  if (status === 403) return "You do not have permission to change this daily work record.";
  if (status === 404) return "This task or workday is no longer available. Refresh and try again.";
  if (status === 409) return "This workday has ended or the task was already carried forward.";
  if (status === 503) return "The daily work service is unavailable. Try again in a moment.";
  return "The change could not be saved. Please try again.";
}

function nullableText(form: FormData, name: string) {
  const value = String(form.get(name) ?? "").trim();
  return value || null;
}

function TaskCard({
  task,
  workDate,
  timeZone,
  editable,
  busy,
  onSave,
}: {
  task: DailyTask;
  workDate: string;
  timeZone: string;
  editable: boolean;
  busy: boolean;
  onSave: (taskId: string, body: object) => Promise<boolean>;
}) {
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const saved = await onSave(task.id, {
      title: String(values.get("title") ?? "").trim(),
      description: nullableText(values, "description"),
      status: String(values.get("status") ?? task.status),
      priority: String(values.get("priority") ?? task.priority),
      blockedReason: nullableText(values, "blockedReason"),
      dueDate: nullableText(values, "dueDate"),
      ...(String(values.get("progressNote") ?? "").trim()
        ? { progressNote: String(values.get("progressNote")).trim() }
        : {}),
    });
    if (saved) form.reset();
  }

  return (
    <article className="rounded-xl border bg-white p-4 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {task.status === "COMPLETED"
            ? <CheckCircle2 aria-hidden="true" className="size-4 text-emerald-600" />
            : task.status === "BLOCKED"
              ? <AlertCircle aria-hidden="true" className="size-4 text-amber-600" />
              : <CircleDashed aria-hidden="true" className="size-4 text-slate-400" />}
          <h3 className="text-sm font-semibold">{task.title}</h3>
        </div>
        <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${task.status === "COMPLETED" ? "bg-emerald-50 text-emerald-700" : task.status === "BLOCKED" ? "bg-amber-50 text-amber-800" : "bg-slate-100 text-slate-700"}`}>{statusLabel(task.status)}</span>
      </div>
      {task.carriedFrom && <p className="mb-3 text-xs text-muted-foreground">Carried from {dayLabel(task.carriedFrom.slice(0, 10))}; original task history is preserved.</p>}
      {!editable ? (
        <div className="space-y-2 text-sm text-muted-foreground">
          {task.description && <p className="whitespace-pre-wrap">{task.description}</p>}
          {task.progressNotes && <p className="whitespace-pre-wrap"><span className="font-medium text-foreground">Progress:</span> {task.progressNotes}</p>}
          {task.blockedReason && <p className="whitespace-pre-wrap"><span className="font-medium text-foreground">Blocked because:</span> {task.blockedReason}</p>}
          <p className="text-xs">Priority: {task.priority.toLowerCase()}{task.dueDate ? ` · Due ${dayLabel(task.dueDate.slice(0, 10))}` : ""}{task.completedAt ? ` · Completed ${timeLabel(task.completedAt, timeZone)}` : ""}</p>
        </div>
      ) : (
        <form className="grid gap-3 sm:grid-cols-2" key={`${task.id}-${task.updatedAt}`} onSubmit={submit}>
          <label className="text-xs font-medium sm:col-span-2">Task
            <input className="mt-1.5 w-full rounded-lg border px-3 py-2 text-sm font-normal" defaultValue={task.title} maxLength={250} name="title" required />
          </label>
          <label className="text-xs font-medium sm:col-span-2">Details
            <textarea className="mt-1.5 min-h-16 w-full rounded-lg border px-3 py-2 text-sm font-normal" defaultValue={task.description ?? ""} maxLength={5000} name="description" rows={2} />
          </label>
          <label className="text-xs font-medium">Status
            <select className="mt-1.5 w-full rounded-lg border bg-white px-3 py-2 text-sm font-normal" defaultValue={task.status} name="status">
              {taskStatuses.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className="text-xs font-medium">Priority
            <select className="mt-1.5 w-full rounded-lg border bg-white px-3 py-2 text-sm font-normal" defaultValue={task.priority} name="priority">
              {["LOW", "MEDIUM", "HIGH", "URGENT"].map(value => <option key={value} value={value}>{value[0] + value.slice(1).toLowerCase()}</option>)}
            </select>
          </label>
          <label className="text-xs font-medium sm:col-span-2">What did you do? / Progress note
            <textarea className="mt-1.5 min-h-16 w-full rounded-lg border px-3 py-2 text-sm font-normal" maxLength={2000} name="progressNote" placeholder="Add a note for today's progress; earlier notes stay in history." rows={2} />
          </label>
          <label className="text-xs font-medium">Blocked reason (if blocked)
            <input className="mt-1.5 w-full rounded-lg border px-3 py-2 text-sm font-normal" defaultValue={task.blockedReason ?? ""} maxLength={2000} name="blockedReason" />
          </label>
          <label className="text-xs font-medium">Due date (optional)
            <input className="mt-1.5 w-full rounded-lg border px-3 py-2 text-sm font-normal" defaultValue={task.dueDate?.slice(0, 10) ?? ""} name="dueDate" type="date" />
          </label>
          <div className="sm:col-span-2">
            <button className="rounded-lg border px-3.5 py-2 text-xs font-semibold hover:bg-muted disabled:opacity-60" disabled={busy} type="submit">{busy ? "Saving…" : "Save task"}</button>
          </div>
        </form>
      )}
      <span className="sr-only">Task date: {workDate}</span>
    </article>
  );
}

function CarryForwardList({
  candidates,
  editable,
  busy,
  onCarry,
}: {
  candidates: CarryForwardCandidate[];
  editable: boolean;
  busy: boolean;
  onCarry: (taskId: string) => void;
}) {
  if (candidates.length === 0) return null;
  return (
    <section className="mt-6 rounded-xl border border-sky-200 bg-sky-50/60 p-5">
      <h2 className="text-sm font-semibold">Unfinished tasks from earlier days</h2>
      <p className="mt-1 text-xs leading-5 text-muted-foreground">Carry a task into today without making a duplicate. Its original work date stays in history.</p>
      <ul className="mt-3 divide-y divide-sky-200">
        {candidates.map(task => (
          <li className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-1 last:pb-1" key={task.id}>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{task.title}</p>
              <p className="mt-1 text-xs text-muted-foreground">From {dayLabel(task.originalWorkDate.slice(0, 10))} · {statusLabel(task.status)}</p>
            </div>
            {editable && <button className="rounded-lg border bg-white px-3 py-2 text-xs font-semibold hover:bg-sky-100 disabled:opacity-60" disabled={busy} onClick={() => onCarry(task.id)} type="button">Carry into today</button>}
          </li>
        ))}
      </ul>
      {!editable && <p className="mt-2 text-xs text-muted-foreground">Start today&apos;s planner to carry these tasks forward.</p>}
    </section>
  );
}

export function DailyWorkPlanner({ data }: { data: DailyWorkData }) {
  const router = useRouter();
  const { log, workDate, today, timeZone } = data;
  const isToday = workDate === today;
  const editable = isToday && log?.status === "OPEN";
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  async function mutate(path: string, method: "POST" | "PATCH", body?: object, confirmation?: string) {
    if (busy) return false;
    if (confirmation && !window.confirm(confirmation)) return false;
    setBusy(path);
    setError("");
    try {
      const response = await sendCsrfRequest(path, method, body);
      if (!response.ok) throw new Error(responseError(response.status));
      router.refresh();
      return true;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The change could not be saved. Please try again.");
      return false;
    } finally {
      setBusy("");
    }
  }

  async function savePlan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    await mutate(`/api/daily-work/${workDate}/plan`, "PATCH", {
      workPlan: nullableText(values, "workPlan"),
      pendingClientMessages: nullableText(values, "pendingClientMessages"),
      followUpTasks: nullableText(values, "followUpTasks"),
      importantNotes: nullableText(values, "importantNotes"),
    });
  }

  async function createTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const saved = await mutate(`/api/daily-work/${workDate}/tasks`, "POST", {
      title: String(values.get("title") ?? "").trim(),
      description: nullableText(values, "description"),
      priority: String(values.get("priority") ?? "MEDIUM"),
      dueDate: nullableText(values, "dueDate"),
    });
    if (saved) form.reset();
  }

  async function saveTask(taskId: string, body: object) {
    return mutate(`/api/daily-work/${workDate}/tasks/${encodeURIComponent(taskId)}`, "PATCH", body);
  }

  async function carryTask(taskId: string) {
    await mutate(`/api/daily-work/${workDate}/carry-forward`, "POST", { taskId });
  }

  async function endDay(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const unfinished = log?.tasks.filter(task => task.status !== "COMPLETED").length ?? 0;
    await mutate(
      `/api/daily-work/${workDate}/end`,
      "POST",
      {
        problemsFaced: nullableText(values, "problemsFaced"),
        tomorrowPlan: nullableText(values, "tomorrowPlan"),
      },
      unfinished > 0
        ? `End today and keep ${unfinished} unfinished task${unfinished === 1 ? "" : "s"} in history? You can carry them into a later day's plan.`
        : "End today's workday?",
    );
  }

  return (
    <div>
      <section className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-medium text-primary">Personal daily planner</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">Daily Work</h1>
          <p className="mt-2 text-sm text-muted-foreground">Write down what you plan to do, track what you completed, and keep unfinished tasks for another day.</p>
        </div>
        <div className="flex items-center gap-2">
          <Link aria-label="Previous day" className="rounded-lg border bg-white px-3 py-2 text-sm hover:bg-muted" href={`/dashboard/daily-work?date=${shiftDate(workDate, -1)}`}>Previous</Link>
          <span className="rounded-lg bg-muted px-3 py-2 text-xs font-medium">{isToday ? "Today" : "History"}</span>
          <Link aria-disabled={workDate >= today} className={`rounded-lg border bg-white px-3 py-2 text-sm ${workDate >= today ? "pointer-events-none opacity-50" : "hover:bg-muted"}`} href={`/dashboard/daily-work?date=${shiftDate(workDate, 1)}`}>Next</Link>
        </div>
      </section>

      <section className="rounded-xl border bg-card p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-lg bg-sky-50 text-sky-700"><CalendarDays aria-hidden="true" className="size-[18px]" /></span>
            <div><h2 className="text-sm font-semibold">{dayLabel(workDate)}</h2><p className="mt-1 text-xs text-muted-foreground">Workday follows {timeZone}</p></div>
          </div>
          {log && <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${log.status === "OPEN" ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-700"}`}>{log.status === "OPEN" ? "In progress" : "Ended"}</span>}
        </div>

        {!log ? (
          <div className="mt-5 rounded-lg bg-muted/60 p-4">
            <p className="text-sm text-muted-foreground">{isToday ? "Your planner has not been started today." : "No daily planner was saved for this date."}</p>
            {isToday && <button className="mt-3 inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60" disabled={Boolean(busy)} onClick={() => void mutate("/api/daily-work/start", "POST")} type="button">
              {busy === "/api/daily-work/start" ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <Clock3 aria-hidden="true" className="size-4" />} Start My Day
            </button>}
          </div>
        ) : (
          <>
            <p className="mt-4 text-xs text-muted-foreground">Started {timeLabel(log.startedAt, timeZone)}{log.endedAt ? ` · Ended ${timeLabel(log.endedAt, timeZone)}` : ""}</p>
            {editable ? (
              <form className="mt-5 grid gap-4 sm:grid-cols-2" key={log.updatedAt} onSubmit={savePlan}>
                <label className="text-xs font-medium sm:col-span-2">Today&apos;s plan
                  <textarea className="mt-1.5 min-h-24 w-full rounded-lg border bg-white px-3 py-2.5 text-sm font-normal" defaultValue={log.workPlan ?? ""} maxLength={10000} name="workPlan" placeholder="What do you want to get done today?" rows={3} />
                </label>
                <label className="text-xs font-medium">Client messages to handle
                  <textarea className="mt-1.5 min-h-20 w-full rounded-lg border bg-white px-3 py-2.5 text-sm font-normal" defaultValue={log.pendingClientMessages ?? ""} maxLength={5000} name="pendingClientMessages" rows={2} />
                </label>
                <label className="text-xs font-medium">Follow-ups
                  <textarea className="mt-1.5 min-h-20 w-full rounded-lg border bg-white px-3 py-2.5 text-sm font-normal" defaultValue={log.followUpTasks ?? ""} maxLength={5000} name="followUpTasks" rows={2} />
                </label>
                <label className="text-xs font-medium sm:col-span-2">Other notes
                  <textarea className="mt-1.5 min-h-16 w-full rounded-lg border bg-white px-3 py-2.5 text-sm font-normal" defaultValue={log.importantNotes ?? ""} maxLength={10000} name="importantNotes" rows={2} />
                </label>
                <div className="sm:col-span-2"><button className="rounded-lg border px-3.5 py-2 text-xs font-semibold hover:bg-muted disabled:opacity-60" disabled={Boolean(busy)} type="submit">{busy.includes("/plan") ? "Saving…" : "Save notes"}</button></div>
              </form>
            ) : (
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                {[["Today's plan", log.workPlan], ["Client messages", log.pendingClientMessages], ["Follow-ups", log.followUpTasks], ["Other notes", log.importantNotes]].map(([label, value]) => <div className="rounded-lg bg-muted/50 p-4" key={label}><h3 className="text-xs font-semibold">{label}</h3><p className="mt-2 whitespace-pre-wrap text-sm leading-5 text-muted-foreground">{value || "No notes."}</p></div>)}
              </div>
            )}
          </>
        )}
      </section>

      <CarryForwardList candidates={data.carryForwardCandidates} editable={Boolean(editable)} busy={Boolean(busy)} onCarry={taskId => void carryTask(taskId)} />

      {log && <>
        <section className="mt-6 rounded-xl border bg-card p-5 shadow-sm sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div><h2 className="text-base font-semibold">To-do list</h2><p className="mt-1 text-xs text-muted-foreground">Update each task as work progresses. Nothing is auto-completed or deleted at day end.</p></div>
            <span className="text-xs text-muted-foreground">{log.tasks.filter(task => task.status === "COMPLETED").length} of {log.tasks.length} done</span>
          </div>
          {log.tasks.length === 0 ? <p className="rounded-lg bg-muted/60 px-4 py-5 text-sm text-muted-foreground">No tasks yet. Add the things you want to get done today.</p> : (
            <div className="space-y-3">{log.tasks.map(task => <TaskCard editable={Boolean(editable)} key={`${task.id}-${task.carriedFrom ?? "original"}`} onSave={saveTask} task={task} timeZone={timeZone} workDate={workDate} busy={Boolean(busy)} />)}</div>
          )}
          {editable && <form className="mt-5 grid gap-3 rounded-lg border border-dashed p-4 sm:grid-cols-2" onSubmit={createTask}>
            <label className="text-xs font-medium sm:col-span-2">New task
              <input autoComplete="off" className="mt-1.5 w-full rounded-lg border px-3 py-2.5 text-sm font-normal" maxLength={250} name="title" placeholder="e.g. Review project progress" required />
            </label>
            <label className="text-xs font-medium sm:col-span-2">Details (optional)
              <textarea className="mt-1.5 min-h-16 w-full rounded-lg border px-3 py-2 text-sm font-normal" maxLength={5000} name="description" rows={2} />
            </label>
            <label className="text-xs font-medium">Priority
              <select className="mt-1.5 w-full rounded-lg border bg-white px-3 py-2 text-sm font-normal" defaultValue="MEDIUM" name="priority">
                {["LOW", "MEDIUM", "HIGH", "URGENT"].map(value => <option key={value} value={value}>{value[0] + value.slice(1).toLowerCase()}</option>)}
              </select>
            </label>
            <label className="text-xs font-medium">Due date (optional)
              <input className="mt-1.5 w-full rounded-lg border px-3 py-2 text-sm font-normal" name="dueDate" type="date" />
            </label>
            <div className="sm:col-span-2"><button className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60" disabled={Boolean(busy)} type="submit"><Plus aria-hidden="true" className="size-4" /> Add task</button></div>
          </form>}
        </section>

        {editable && <section className="mt-6 rounded-xl border bg-card p-5 shadow-sm sm:p-6">
          <div className="mb-4"><h2 className="text-base font-semibold">End My Day</h2><p className="mt-1 text-xs leading-5 text-muted-foreground">Task status and progress notes record what you completed. Unfinished tasks remain saved and can be carried into a later day.</p></div>
          <form className="grid gap-4 sm:grid-cols-2" onSubmit={endDay}>
            <label className="text-xs font-medium">Problems or blockers
              <textarea className="mt-1.5 min-h-20 w-full rounded-lg border px-3 py-2.5 text-sm font-normal" defaultValue={log.problemsFaced ?? ""} maxLength={5000} name="problemsFaced" rows={3} />
            </label>
            <label className="text-xs font-medium">Plan for tomorrow
              <textarea className="mt-1.5 min-h-20 w-full rounded-lg border px-3 py-2.5 text-sm font-normal" defaultValue={log.tomorrowPlan ?? ""} maxLength={10000} name="tomorrowPlan" rows={3} />
            </label>
            <div className="sm:col-span-2"><button className="rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60" disabled={Boolean(busy)} type="submit">{busy.includes("/end") ? "Ending…" : "End My Day"}</button></div>
          </form>
        </section>}

        {!editable && log.status === "ENDED" && <section className="mt-6 rounded-xl border bg-card p-5 sm:p-6">
          <h2 className="text-base font-semibold">End-of-day notes</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {[["Problems or blockers", log.problemsFaced], ["Plan for tomorrow", log.tomorrowPlan]].map(([label, value]) => <div className="rounded-lg bg-muted/50 p-4" key={label}><h3 className="text-xs font-semibold">{label}</h3><p className="mt-2 whitespace-pre-wrap text-sm leading-5 text-muted-foreground">{value || "No notes."}</p></div>)}
          </div>
        </section>}
      </>}

      {error && <p className="mt-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">{error}</p>}
    </div>
  );
}
