"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Archive, LoaderCircle, RotateCcw } from "lucide-react";

export function ProjectArchiveAction({ projectId, archived }: { projectId: string; archived: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function changeArchiveState() {
    if (busy) return;
    if (!archived && !window.confirm("Archive this project? Its history will be kept, and it can be restored later.")) return;
    setBusy(true);
    setError("");
    try {
      const csrfResponse = await fetch("/api/auth/csrf", { cache: "no-store" });
      if (!csrfResponse.ok) throw new Error("The project service is unavailable. Try again in a moment.");
      const csrfData: unknown = await csrfResponse.json();
      if (typeof csrfData !== "object" || csrfData === null || !("csrfToken" in csrfData) || typeof csrfData.csrfToken !== "string") {
        throw new Error("Could not verify this project update. Reload and try again.");
      }
      const action = archived ? "restore" : "archive";
      const response = await fetch(`/api/projects/${encodeURIComponent(projectId)}/${action}`, {
        method: "POST",
        headers: { "x-csrf-token": csrfData.csrfToken },
      });
      if (!response.ok) {
        if (response.status === 401) throw new Error("Your session has expired. Sign in again to continue.");
        if (response.status === 403) throw new Error("You do not have permission to change projects, or this request could not be verified.");
        if (response.status === 404) throw new Error("This project is no longer available.");
        if (response.status === 503) throw new Error("The project service is unavailable. Try again in a moment.");
        throw new Error("The project could not be updated. Please try again.");
      }
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The project could not be updated. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-2">
      <button
        className="inline-flex items-center gap-2 rounded-lg border bg-white px-3.5 py-2.5 text-sm font-medium hover:bg-muted disabled:opacity-60"
        disabled={busy}
        onClick={() => void changeArchiveState()}
        type="button"
      >
        {busy ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : archived ? <RotateCcw aria-hidden="true" className="size-4" /> : <Archive aria-hidden="true" className="size-4" />}
        {busy ? "Updating..." : archived ? "Restore project" : "Archive project"}
      </button>
      {error && <p className="max-w-xs text-right text-xs text-red-700" role="alert">{error}</p>}
    </div>
  );
}
