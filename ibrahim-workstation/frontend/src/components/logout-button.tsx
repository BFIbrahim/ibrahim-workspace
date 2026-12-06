"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut, LoaderCircle } from "lucide-react";

export function LogoutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function logout() {
    setBusy(true);
    setError("");
    try {
      const csrfResponse = await fetch("/api/auth/csrf", { cache: "no-store" });
      if (!csrfResponse.ok) throw new Error("Could not verify sign-out.");
      const csrfData: unknown = await csrfResponse.json();
      if (typeof csrfData !== "object" || csrfData === null || !("csrfToken" in csrfData) ||
          typeof csrfData.csrfToken !== "string") throw new Error("Could not verify sign-out.");

      const response = await fetch("/api/auth/logout", {
        method: "POST",
        headers: { "x-csrf-token": csrfData.csrfToken },
      });
      if (!response.ok) throw new Error("Sign-out could not be completed.");
      router.replace("/login");
      router.refresh();
    } catch {
      setError("Sign-out could not be completed. Please try again.");
      setBusy(false);
    }
  }

  return (
    <div>
      <button
        className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm text-muted-foreground transition hover:bg-muted hover:text-foreground disabled:opacity-60"
        disabled={busy}
        onClick={() => void logout()}
        type="button"
      >
        {busy ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <LogOut aria-hidden="true" className="size-4" />}
        Sign out
      </button>
      {error && <p className="px-3 text-xs text-red-700" role="alert">{error}</p>}
    </div>
  );
}
