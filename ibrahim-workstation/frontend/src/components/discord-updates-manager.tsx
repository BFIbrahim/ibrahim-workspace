"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  Clock3,
  LoaderCircle,
  RefreshCw,
  Send,
  ShieldAlert,
} from "lucide-react";
import { sendCsrfRequest } from "@/lib/csrf-request";
import {
  isDiscordSendResult,
  isDiscordUpdatesData,
} from "@/lib/discord-updates";
import type {
  DiscordUpdate,
  DiscordUpdateKind,
  DiscordUpdatesData,
} from "@/lib/discord-updates";

function responseError(status: number) {
  if (status === 400) return "The selected date or message is invalid. Check the message length and try again.";
  if (status === 401) return "Your session has expired. Sign in again to continue.";
  if (status === 404) return "The selected workday or update could not be found.";
  if (status === 409) return "The delivery state changed. Refresh the page and review the current status before retrying.";
  if (status === 503) return "The Discord webhook is not configured or the service is unavailable.";
  return "The Discord update could not be saved. Refresh and check its delivery status before retrying.";
}

function statusLabel(status: DiscordUpdate["status"]) {
  if (status === "SENT") return "Delivered";
  if (status === "FAILED") return "Not confirmed";
  return "Sending";
}

function timestampLabel(value: string, timeZone: string) {
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone,
  }).format(new Date(value));
}

export function DiscordUpdatesManager({
  initialDate,
  userName,
  timeZone,
}: {
  initialDate: string;
  userName: string;
  timeZone: string;
}) {
  const [date, setDate] = useState(initialDate);
  const [kind, setKind] = useState<DiscordUpdateKind>("START_OF_DAY");
  const [reloadCount, setReloadCount] = useState(0);
  const [loaded, setLoaded] = useState<{
    date: string;
    data: DiscordUpdatesData | null;
    error: string;
  } | null>(null);
  const [draft, setDraft] = useState<{ key: string; content: string } | null>(null);
  const [busy, setBusy] = useState("");
  const [actionMessage, setActionMessage] = useState("");
  const [actionError, setActionError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void fetch(`/api/discord-updates?date=${encodeURIComponent(date)}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async response => {
        if (!response.ok) throw new Error(responseError(response.status));
        const result: unknown = await response.json();
        if (!isDiscordUpdatesData(result)) throw new Error("The Discord updates service returned invalid data.");
        setLoaded({ date, data: result, error: "" });
      })
      .catch(caught => {
        if (!controller.signal.aborted) {
          setLoaded({
            date,
            data: null,
            error: caught instanceof Error ? caught.message : "Discord updates could not be loaded.",
          });
        }
      });
    return () => controller.abort();
  }, [date, reloadCount]);

  const data = loaded?.date === date ? loaded.data : null;
  const loading = !loaded || loaded.date !== date;
  const loadError = loaded?.date === date ? loaded.error : "";
  const update = data?.updates.find(item => item.kind === kind);
  const draftKey = `${date}:${kind}:${update?.id ?? "new"}`;
  const defaultContent = update?.content ?? data?.previews[kind] ?? "";
  const content = draft?.key === draftKey ? draft.content : defaultContent;
  const contentTooLong = content.length > 2000;
  const reconcileAvailable = Boolean(update && update.canReconcile);
  const inFlight = update?.status === "PENDING" && !update.canReconcile;
  const endWorkdayRequired = kind === "END_OF_DAY" && data?.log?.status !== "ENDED";
  const sendDisabled = busy !== "" ||
    !data?.webhookConfigured ||
    !data?.log ||
    !content.trim() ||
    contentTooLong ||
    endWorkdayRequired ||
    update?.status === "SENT" ||
    update?.status === "PENDING" ||
    Boolean(update?.uncertainDelivery);

  async function sendUpdate() {
    if (!data || sendDisabled) return;
    const confirmation = `Send this exact ${kind === "START_OF_DAY" ? "start-of-day" : "end-of-day"} preview to the configured Discord channel? Review names and work details before continuing.`;
    if (!window.confirm(confirmation)) return;
    setBusy("send");
    setActionError("");
    setActionMessage("");
    try {
      const response = await sendCsrfRequest("/api/discord-updates", "POST", {
        date,
        kind,
        content,
      });
      if (!response.ok) throw new Error(responseError(response.status));
      const result: unknown = await response.json();
      if (!isDiscordSendResult(result)) throw new Error("Discord returned an invalid delivery result.");
      setActionMessage(result.message);
      if (!result.delivered) setActionError(result.message);
      setDraft(null);
      setReloadCount(value => value + 1);
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : "The update could not be sent.");
      setReloadCount(value => value + 1);
    } finally {
      setBusy("");
    }
  }

  async function reconcile(updateId: string, outcome: "VERIFIED_DELIVERED" | "VERIFIED_NOT_DELIVERED") {
    const delivered = outcome === "VERIFIED_DELIVERED";
    const confirmation = delivered
      ? "Confirm only if you found this exact update in Discord. Mark it as delivered?"
      : "Confirm only if you checked the Discord channel and verified the update is absent. Allow a retry?";
    if (!window.confirm(confirmation)) return;
    setBusy(updateId);
    setActionError("");
    setActionMessage("");
    try {
      const response = await sendCsrfRequest(`/api/discord-updates/${updateId}/reconcile`, "POST", { outcome });
      if (!response.ok) throw new Error(responseError(response.status));
      const result: unknown = await response.json();
      if (typeof result !== "object" || result === null || !("message" in result) || typeof result.message !== "string") {
        throw new Error("The reconciliation result was invalid.");
      }
      setActionMessage(result.message);
      setReloadCount(value => value + 1);
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : "The delivery could not be reconciled.");
      setReloadCount(value => value + 1);
    } finally {
      setBusy("");
    }
  }

  const title = kind === "START_OF_DAY" ? "Start-of-day update" : "End-of-day update";

  return (
    <div className="mx-auto max-w-5xl">
      <header className="mb-6">
        <p className="text-sm font-medium text-primary">Manual delivery · {userName}</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">Discord Updates</h1>
        <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
          Review and edit the exact message first. Nothing is sent automatically; each delivery needs your confirmation.
        </p>
      </header>

      <section className="mb-5 grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-[1fr_auto] sm:items-end">
        <label className="text-xs font-medium">Work date
          <input
            className="mt-1.5 w-full rounded-lg border bg-white px-3 py-2 text-sm font-normal sm:max-w-xs"
            max={data?.today ?? initialDate}
            onChange={event => {
              setDate(event.target.value);
              setActionError("");
              setActionMessage("");
            }}
            type="date"
            value={date}
          />
        </label>
        <button
          className="inline-flex items-center justify-center gap-2 rounded-lg border bg-white px-3.5 py-2 text-sm font-semibold hover:bg-muted disabled:opacity-60"
          disabled={loading || busy !== ""}
          onClick={() => setReloadCount(value => value + 1)}
          type="button"
        >
          <RefreshCw aria-hidden="true" className="size-4" /> Refresh status
        </button>
      </section>

      {data && !data.webhookConfigured && !loading && !loadError && (
        <div className="mb-5 flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950" role="status">
          <ShieldAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-amber-700" />
          <p>Preview is available, but sending is disabled until <code>{data.webhookConfigKey}</code> is configured for your account in the backend&apos;s private environment. The URL is never shown in this page.</p>
        </div>
      )}

      {actionMessage && !actionError && <p className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800" role="status">{actionMessage}</p>}
      {actionError && <p className="mb-4 flex gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800" role="alert"><AlertCircle aria-hidden="true" className="size-4 shrink-0" />{actionError}</p>}

      <section className="rounded-xl border bg-card p-4 sm:p-6">
        <div className="grid gap-3 sm:grid-cols-2" role="group" aria-label="Update type">
          {([
            ["START_OF_DAY", "Start of day"],
            ["END_OF_DAY", "End of day"],
          ] as const).map(([value, label]) => (
            <button
              aria-pressed={kind === value}
              className={`rounded-lg border px-4 py-3 text-left text-sm font-semibold ${kind === value ? "border-primary bg-primary/5 text-primary" : "bg-white hover:bg-muted"}`}
              key={value}
              onClick={() => setKind(value)}
              type="button"
            >
              {label}
              <span className="mt-1 block text-xs font-normal text-muted-foreground">{value === "START_OF_DAY" ? "Assigned projects + today's TODOs" : "Completed/open TODOs + end note and tomorrow plan"}</span>
            </button>
          ))}
        </div>

        {loading && <p className="mt-6 flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> Loading workday and delivery status…</p>}
        {!loading && loadError && <p className="mt-6 text-sm text-red-700" role="alert">{loadError}</p>}
        {!loading && !loadError && !data?.log && (
          <div className="mt-6 rounded-lg border border-sky-200 bg-sky-50 p-4 text-sm">
            <p className="font-medium">There is no work log for {date}.</p>
            <Link className="mt-2 inline-block font-semibold text-primary underline" href={`/dashboard/daily-work?date=${date}`}>Open Daily Work</Link>
          </div>
        )}
        {!loading && !loadError && data?.log && (
          <>
            <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-b pb-3">
              <div>
                <h2 className="font-semibold">{title}</h2>
                <p className="mt-1 text-xs text-muted-foreground">{date} · Workday {data.log.status.toLowerCase()}</p>
              </div>
              {update && (
                <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${update.status === "SENT" ? "bg-emerald-50 text-emerald-700" : update.uncertainDelivery || update.status === "PENDING" ? "bg-amber-50 text-amber-800" : "bg-slate-100 text-slate-700"}`}>
                  {update.status === "SENT" ? <CheckCircle2 aria-hidden="true" className="size-3.5" /> : <Clock3 aria-hidden="true" className="size-3.5" />}
                  {statusLabel(update.status)}
                </span>
              )}
            </div>

            {endWorkdayRequired && <p className="mt-4 rounded-lg bg-muted/50 p-3 text-sm text-muted-foreground">End this workday in <Link className="font-semibold text-primary underline" href={`/dashboard/daily-work?date=${date}`}>Daily Work</Link> before preparing its end-of-day message.</p>}

            {update?.errorMessage && (
              <p className={`mt-4 rounded-lg p-3 text-sm ${update.uncertainDelivery ? "border border-amber-200 bg-amber-50 text-amber-900" : "border bg-muted/40 text-muted-foreground"}`}>
                {update.errorMessage}
              </p>
            )}

            {reconcileAvailable && update && (
              <div className="mt-4 rounded-lg border border-amber-300 bg-amber-50 p-4">
                <h3 className="font-semibold text-amber-950">Check Discord before deciding</h3>
                <p className="mt-1 text-sm text-amber-900">The app cannot tell whether Discord received this message. Inspect the channel, then choose the matching outcome. Retrying before checking could create a duplicate.</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button className="rounded-lg border border-amber-400 bg-white px-3 py-2 text-xs font-semibold text-amber-950 disabled:opacity-60" disabled={busy !== ""} onClick={() => void reconcile(update.id, "VERIFIED_DELIVERED")} type="button">I verified it was delivered</button>
                  <button className="rounded-lg border border-amber-400 bg-white px-3 py-2 text-xs font-semibold text-amber-950 disabled:opacity-60" disabled={busy !== ""} onClick={() => void reconcile(update.id, "VERIFIED_NOT_DELIVERED")} type="button">I verified it was not delivered</button>
                </div>
              </div>
            )}
            {inFlight && (
              <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">A delivery is pending. Do not retry; refresh the status shortly. Reconciliation becomes available only if the result remains unresolved.</p>
            )}

            <label className="mt-5 block text-xs font-medium">Editable message preview
              <textarea
                className="mt-1.5 min-h-56 w-full rounded-lg border bg-white px-3 py-2 font-mono text-sm font-normal leading-6"
                disabled={Boolean(update?.status === "SENT" || update?.status === "PENDING" || update?.uncertainDelivery) || endWorkdayRequired}
                maxLength={2000}
                onChange={event => setDraft({ key: draftKey, content: event.target.value })}
                value={content}
              />
            </label>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <p className={`text-xs ${contentTooLong ? "font-semibold text-red-700" : "text-muted-foreground"}`}>
                {content.length}/2000 characters · Mention notifications are disabled.
              </p>
              <button
                className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                disabled={sendDisabled}
                onClick={() => void sendUpdate()}
                type="button"
              >
                {busy === "send" ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <Send aria-hidden="true" className="size-4" />}
                {busy === "send" ? "Sending…" : update?.status === "FAILED" ? "Retry delivery" : "Review and send"}
              </button>
            </div>

            {update && update.attempts.length > 0 && (
              <section className="mt-6 border-t pt-4">
                <h3 className="text-sm font-semibold">Delivery history</h3>
                <ol className="mt-2 divide-y">
                  {update.attempts.map(attempt => (
                    <li className="py-2 text-xs text-muted-foreground" key={attempt.id}>
                      Attempt {attempt.attemptNumber} · {statusLabel(attempt.status)} · {timestampLabel(attempt.startedAt, timeZone)}
                      {attempt.httpStatus && ` · HTTP ${attempt.httpStatus}`}
                      {attempt.errorCode === "MANUAL_RECONCILIATION" && " · Outcome manually reconciled"}
                    </li>
                  ))}
                </ol>
              </section>
            )}
          </>
        )}
      </section>

      <p className="mt-4 text-xs leading-5 text-muted-foreground">
        Preview content is assembled from your assigned projects and TODOs. Review it for private or client-sensitive details before sending. Discord delivery is never automatic.
      </p>
    </div>
  );
}
