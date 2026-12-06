"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, LoaderCircle, LockKeyhole } from "lucide-react";

type CsrfState = "loading" | "ready" | "unavailable";

async function requestCsrfToken() {
  const response = await fetch("/api/auth/csrf", { cache: "no-store" });
  if (!response.ok) throw new Error("Authentication service is unavailable.");
  const data: unknown = await response.json();
  if (typeof data !== "object" || data === null || !("csrfToken" in data) ||
      typeof data.csrfToken !== "string") {
    throw new Error("Could not verify this sign-in request.");
  }
  return data.csrfToken;
}

export function LoginForm() {
  const router = useRouter();
  const [csrfToken, setCsrfToken] = useState("");
  const [csrfState, setCsrfState] = useState<CsrfState>("loading");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  async function loadCsrfToken() {
    setCsrfState("loading");
    setError("");
    try {
      setCsrfToken(await requestCsrfToken());
      setCsrfState("ready");
    } catch {
      setCsrfToken("");
      setCsrfState("unavailable");
      setError("The sign-in service is unavailable. Try again in a moment.");
    }
  }

  useEffect(() => {
    let active = true;
    requestCsrfToken().then(token => {
      if (active) {
        setCsrfToken(token);
        setCsrfState("ready");
      }
    }).catch(() => {
      if (active) {
        setCsrfState("unavailable");
        setError("The sign-in service is unavailable. Try again in a moment.");
      }
    });
    return () => { active = false; };
  }, []);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!csrfToken || submitting) return;
    setSubmitting(true);
    setError("");
    const formData = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json", "x-csrf-token": csrfToken },
        body: JSON.stringify({
          email: formData.get("email"),
          password: formData.get("password"),
        }),
      });
      if (response.ok) {
        router.replace("/dashboard");
        router.refresh();
      } else if (response.status === 401) {
        setError("The email or password is incorrect.");
      } else if (response.status === 429) {
        setError("Too many sign-in attempts. Please try again later.");
      } else if (response.status === 403) {
        setError("This sign-in request could not be verified. Reload and try again.");
      } else if (response.status === 503) {
        setError("The sign-in service is unavailable. Try again in a moment.");
      } else {
        setError("Sign-in could not be completed. Check your details and try again.");
      }
    } catch {
      setError("The sign-in service is unavailable. Try again in a moment.");
    } finally {
      setSubmitting(false);
    }
  }

  const disabled = submitting || csrfState !== "ready";

  return (
    <form className="mt-8 space-y-5" onSubmit={handleSubmit}>
      <div>
        <label className="mb-2 block text-sm font-medium" htmlFor="email">Email address</label>
        <input
          autoComplete="username"
          className="w-full rounded-lg border bg-white px-3.5 py-3 text-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10"
          id="email"
          name="email"
          required
          type="email"
        />
      </div>
      <div>
        <div className="mb-2 flex items-center justify-between gap-3">
          <label className="block text-sm font-medium" htmlFor="password">Password</label>
          <span className="text-xs text-muted-foreground">Keep your password private</span>
        </div>
        <input
          autoComplete="current-password"
          className="w-full rounded-lg border bg-white px-3.5 py-3 text-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10"
          id="password"
          name="password"
          required
          type="password"
        />
      </div>
      {error && <p className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-800" role="alert">{error}</p>}
      {csrfState === "unavailable" && (
        <button className="text-sm font-medium text-primary underline underline-offset-4" onClick={() => void loadCsrfToken()} type="button">
          Retry connection
        </button>
      )}
      <button
        className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
        disabled={disabled}
        type="submit"
      >
        {submitting || csrfState === "loading"
          ? <><LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> {submitting ? "Signing in..." : "Connecting..."}</>
          : <><LockKeyhole aria-hidden="true" className="size-4" /> Sign in <ArrowRight aria-hidden="true" className="ml-auto size-4" /></>}
      </button>
      <p className="text-center text-xs leading-5 text-muted-foreground">This is a private workspace. New accounts are provisioned by an administrator.</p>
    </form>
  );
}
