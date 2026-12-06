"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Archive, LoaderCircle, RotateCcw, UserRoundCheck, UserRoundMinus } from "lucide-react";
import { sendCsrfRequest } from "@/lib/csrf-request";

export function DeveloperStateActions({
  developerId,
  active,
  archived,
}: {
  developerId: string;
  active: boolean;
  archived: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  async function changeState(action: "deactivate" | "reactivate" | "archive" | "restore") {
    if (busy) return;
    if (action === "deactivate" && !window.confirm("Deactivate this developer? Current project assignments will be closed and kept in history.")) return;
    if (action === "archive" && !window.confirm("Archive this developer? Current project assignments will be closed, and all history will be kept.")) return;
    setBusy(action);
    setError("");
    try {
      const response = await sendCsrfRequest(`/api/developers/${encodeURIComponent(developerId)}/${action}`, "POST");
      if (!response.ok) {
        if (response.status === 401) throw new Error("Your session has expired. Sign in again to continue.");
        if (response.status === 403) throw new Error("You do not have permission to change developer status, or this request could not be verified.");
        if (response.status === 404) throw new Error("The developer is no longer available for that action.");
        if (response.status === 503) throw new Error("The developer service is unavailable. Try again in a moment.");
        throw new Error("The developer status could not be changed. Please try again.");
      }
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The developer status could not be changed. Please try again.");
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex flex-wrap justify-end gap-2">
        {archived ? (
          <button className="inline-flex items-center gap-2 rounded-lg border bg-white px-3 py-2 text-sm font-medium hover:bg-muted disabled:opacity-60" disabled={Boolean(busy)} onClick={() => void changeState("restore")} type="button">
            {busy === "restore" ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <RotateCcw aria-hidden="true" className="size-4" />} Restore
          </button>
        ) : (
          <>
            <button className="inline-flex items-center gap-2 rounded-lg border bg-white px-3 py-2 text-sm font-medium hover:bg-muted disabled:opacity-60" disabled={Boolean(busy)} onClick={() => void changeState(active ? "deactivate" : "reactivate")} type="button">
              {busy === "deactivate" || busy === "reactivate" ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : active ? <UserRoundMinus aria-hidden="true" className="size-4" /> : <UserRoundCheck aria-hidden="true" className="size-4" />}
              {active ? "Deactivate" : "Reactivate"}
            </button>
            <button className="inline-flex items-center gap-2 rounded-lg border bg-white px-3 py-2 text-sm font-medium hover:bg-muted disabled:opacity-60" disabled={Boolean(busy)} onClick={() => void changeState("archive")} type="button">
              {busy === "archive" ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <Archive aria-hidden="true" className="size-4" />} Archive
            </button>
          </>
        )}
      </div>
      {error && <p className="max-w-sm text-right text-xs text-red-700" role="alert">{error}</p>}
    </div>
  );
}
