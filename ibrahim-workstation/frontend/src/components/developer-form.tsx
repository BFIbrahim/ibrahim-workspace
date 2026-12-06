"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Save } from "lucide-react";
import { sendCsrfRequest } from "@/lib/csrf-request";
import type { Developer } from "@/lib/developers";

const fieldClass = "mt-1.5 w-full rounded-lg border bg-white px-3 py-2.5 text-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10";

export function DeveloperForm({ developer }: { developer?: Developer }) {
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError("");
    const formData = new FormData(event.currentTarget);
    const read = (key: string) => {
      const field = formData.get(key);
      return typeof field === "string" ? field.trim() : "";
    };
    const body = {
      name: read("name"),
      email: read("email") || null,
      contactInformation: read("contactInformation") || null,
      internalNotes: read("internalNotes") || null,
    };
    try {
      const response = await sendCsrfRequest(
        developer ? `/api/developers/${encodeURIComponent(developer.id)}` : "/api/developers",
        developer ? "PATCH" : "POST",
        body,
      );
      if (response.ok) {
        const result: unknown = await response.json();
        if (typeof result === "object" && result !== null && "id" in result && typeof result.id === "string") {
          router.push(`/dashboard/developers/${encodeURIComponent(result.id)}`);
          router.refresh();
          return;
        }
        throw new Error("The profile was saved, but its details could not be opened.");
      }
      if (response.status === 401) throw new Error("Your session has expired. Sign in again to continue.");
      if (response.status === 403) throw new Error("You do not have permission to change developer profiles, or this request could not be verified.");
      if (response.status === 400) throw new Error("Check the name and email address, then try again.");
      if (response.status === 503) throw new Error("The developer service is unavailable. Try again in a moment.");
      throw new Error("The developer profile could not be saved. Please try again.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The developer profile could not be saved. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="space-y-6" onSubmit={handleSubmit}>
      <section className="grid gap-5 rounded-xl border bg-card p-5 sm:grid-cols-2 sm:p-6">
        <div>
          <label className="block text-sm font-medium" htmlFor="developer-name">Developer name <span aria-hidden="true" className="text-red-600">*</span></label>
          <input autoComplete="name" className={fieldClass} defaultValue={developer?.name} id="developer-name" maxLength={150} name="name" required />
        </div>
        <div>
          <label className="block text-sm font-medium" htmlFor="developer-email">Email address <span className="text-xs font-normal text-muted-foreground">(optional)</span></label>
          <input autoComplete="email" className={fieldClass} defaultValue={developer?.email ?? ""} id="developer-email" maxLength={254} name="email" type="email" />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-sm font-medium" htmlFor="contact-information">Contact information <span className="text-xs font-normal text-muted-foreground">(optional)</span></label>
          <textarea className={fieldClass} defaultValue={developer?.contactInformation ?? ""} id="contact-information" maxLength={2000} name="contactInformation" rows={3} />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-sm font-medium" htmlFor="developer-notes">Internal notes <span className="text-xs font-normal text-muted-foreground">(optional)</span></label>
          <textarea className={fieldClass} defaultValue={developer?.internalNotes ?? ""} id="developer-notes" maxLength={10000} name="internalNotes" rows={4} />
        </div>
      </section>
      {error && <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">{error}</p>}
      <div className="flex flex-wrap justify-end gap-3">
        <button className="rounded-lg border bg-white px-4 py-2.5 text-sm font-medium hover:bg-muted" onClick={() => router.back()} type="button">Cancel</button>
        <button className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60" disabled={submitting} type="submit">
          {submitting ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <Save aria-hidden="true" className="size-4" />}
          {submitting ? "Saving..." : developer ? "Save changes" : "Create developer"}
        </button>
      </div>
    </form>
  );
}
