"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Save } from "lucide-react";
import type { Project } from "@/lib/projects";

const fieldClass = "mt-1.5 w-full rounded-lg border bg-white px-3 py-2.5 text-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10";
const labelClass = "block text-sm font-medium";

async function submitProject(path: string, method: "POST" | "PATCH", body: object) {
  const csrfResponse = await fetch("/api/auth/csrf", { cache: "no-store" });
  if (!csrfResponse.ok) throw new Error("The project service is unavailable. Try again in a moment.");
  const csrfData: unknown = await csrfResponse.json();
  if (typeof csrfData !== "object" || csrfData === null || !("csrfToken" in csrfData) || typeof csrfData.csrfToken !== "string") {
    throw new Error("Could not verify this project update. Reload and try again.");
  }
  return fetch(path, {
    method,
    headers: { "content-type": "application/json", "x-csrf-token": csrfData.csrfToken },
    body: JSON.stringify(body),
  });
}

function value(formData: FormData, key: string) {
  const entry = formData.get(key);
  return typeof entry === "string" ? entry.trim() : "";
}

function nullableValue(formData: FormData, key: string) {
  return value(formData, key) || null;
}

export function ProjectForm({ project }: { project?: Project }) {
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError("");

    const formData = new FormData(event.currentTarget);
    const progress = Number(value(formData, "progress"));
    const body = {
      name: value(formData, "name"),
      clientName: value(formData, "clientName"),
      websiteUrl: nullableValue(formData, "websiteUrl"),
      description: nullableValue(formData, "description"),
      status: value(formData, "status"),
      priority: value(formData, "priority"),
      startDate: nullableValue(formData, "startDate"),
      deadline: nullableValue(formData, "deadline"),
      progress,
      nextAction: nullableValue(formData, "nextAction"),
      clientStatus: value(formData, "clientStatus"),
      internalNotes: nullableValue(formData, "internalNotes"),
      excludeFromDeveloperFeedback: formData.get("excludeFromDeveloperFeedback") === "on",
    };

    try {
      const response = await submitProject(
        project ? `/api/projects/${encodeURIComponent(project.id)}` : "/api/projects",
        project ? "PATCH" : "POST",
        body,
      );
      if (response.ok) {
        const result: unknown = await response.json();
        if (typeof result === "object" && result !== null && "id" in result && typeof result.id === "string") {
          router.push(`/dashboard/projects/${encodeURIComponent(result.id)}`);
          router.refresh();
          return;
        }
        throw new Error("The project was saved, but its details could not be opened.");
      }
      if (response.status === 401) throw new Error("Your session has expired. Sign in again to continue.");
      if (response.status === 403) throw new Error("You do not have permission to change projects, or this request could not be verified.");
      if (response.status === 400) throw new Error("Check the project details. The deadline must not be before the start date.");
      if (response.status === 503) throw new Error("The project service is unavailable. Try again in a moment.");
      throw new Error("The project could not be saved. Please try again.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The project could not be saved. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="space-y-6" onSubmit={handleSubmit}>
      <section className="grid gap-5 rounded-xl border bg-card p-5 sm:grid-cols-2 sm:p-6">
        <div>
          <label className={labelClass} htmlFor="project-name">Project name <span aria-hidden="true" className="text-red-600">*</span></label>
          <input className={fieldClass} defaultValue={project?.name} id="project-name" maxLength={200} name="name" required />
        </div>
        <div>
          <label className={labelClass} htmlFor="client-name">Client name <span aria-hidden="true" className="text-red-600">*</span></label>
          <input className={fieldClass} defaultValue={project?.clientName} id="client-name" maxLength={200} name="clientName" required />
        </div>
        <div>
          <label className={labelClass} htmlFor="website-url">Website URL</label>
          <input className={fieldClass} defaultValue={project?.websiteUrl ?? ""} id="website-url" maxLength={2048} name="websiteUrl" placeholder="https://" type="url" />
        </div>
        <div>
          <label className={labelClass} htmlFor="project-priority">Priority</label>
          <select className={fieldClass} defaultValue={project?.priority ?? "MEDIUM"} id="project-priority" name="priority">
            <option value="LOW">Low</option><option value="MEDIUM">Medium</option><option value="HIGH">High</option><option value="URGENT">Urgent</option>
          </select>
        </div>
        <div>
          <label className={labelClass} htmlFor="project-status">Status</label>
          <select className={fieldClass} defaultValue={project?.status ?? "NOT_STARTED"} id="project-status" name="status">
            <option value="NOT_STARTED">Not started</option><option value="IN_PROGRESS">In progress</option><option value="ON_HOLD">On hold</option><option value="COMPLETED">Completed</option><option value="CANCELLED">Cancelled</option>
          </select>
        </div>
        <div>
          <label className={labelClass} htmlFor="client-status">Client status</label>
          <select className={fieldClass} defaultValue={project?.clientStatus ?? "NO_ACTION_REQUIRED"} id="client-status" name="clientStatus">
            <option value="NO_ACTION_REQUIRED">No action required</option><option value="AWAITING_CLIENT">Awaiting client</option><option value="ACTION_REQUIRED">Action required</option><option value="RESOLVED">Resolved</option>
          </select>
        </div>
        <div>
          <label className={labelClass} htmlFor="start-date">Start date</label>
          <input className={fieldClass} defaultValue={project?.startDate?.slice(0, 10) ?? ""} id="start-date" name="startDate" type="date" />
        </div>
        <div>
          <label className={labelClass} htmlFor="deadline">Deadline</label>
          <input className={fieldClass} defaultValue={project?.deadline?.slice(0, 10) ?? ""} id="deadline" name="deadline" type="date" />
        </div>
        <div>
          <label className={labelClass} htmlFor="progress">Progress (%)</label>
          <input className={fieldClass} defaultValue={project?.progress ?? 0} id="progress" max={100} min={0} name="progress" type="number" />
        </div>
        <div>
          <label className={labelClass} htmlFor="next-action">Next action</label>
          <input className={fieldClass} defaultValue={project?.nextAction ?? ""} id="next-action" maxLength={2000} name="nextAction" />
        </div>
        <div className="sm:col-span-2">
          <label className={labelClass} htmlFor="description">Description</label>
          <textarea className={fieldClass} defaultValue={project?.description ?? ""} id="description" maxLength={10000} name="description" rows={4} />
        </div>
        <div className="sm:col-span-2">
          <label className={labelClass} htmlFor="internal-notes">Internal notes</label>
          <textarea className={fieldClass} defaultValue={project?.internalNotes ?? ""} id="internal-notes" maxLength={10000} name="internalNotes" rows={4} />
        </div>
        <div className="sm:col-span-2 rounded-lg border p-4">
          <label className="flex items-start gap-3 text-sm font-medium" htmlFor="exclude-feedback">
            <input className="mt-0.5 size-4 accent-primary" defaultChecked={project?.excludeFromDeveloperFeedback ?? false} id="exclude-feedback" name="excludeFromDeveloperFeedback" type="checkbox" />
            <span>Exclude this project from developer performance feedback and reports
              <span className="mt-1 block text-xs font-normal leading-5 text-muted-foreground">When enabled, evaluations for this project cannot be added and existing evaluations are hidden from performance views.</span>
            </span>
          </label>
        </div>
      </section>
      {error && <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">{error}</p>}
      <div className="flex flex-wrap justify-end gap-3">
        <button className="rounded-lg border bg-white px-4 py-2.5 text-sm font-medium hover:bg-muted" onClick={() => router.back()} type="button">Cancel</button>
        <button className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60" disabled={submitting} type="submit">
          {submitting ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <Save aria-hidden="true" className="size-4" />}
          {submitting ? "Saving..." : project ? "Save changes" : "Create project"}
        </button>
      </div>
    </form>
  );
}
