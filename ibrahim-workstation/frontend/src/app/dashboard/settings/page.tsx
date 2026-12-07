import { AlertCircle } from "lucide-react";
import { redirect } from "next/navigation";
import { SettingsManager } from "@/components/settings-manager";
import { getCurrentUser } from "@/lib/auth";

export default async function SettingsPage() {
  const result = await getCurrentUser();
  if (result.kind === "unauthenticated") redirect("/login");
  if (result.kind === "unavailable") {
    return (
      <section className="rounded-xl border border-amber-200 bg-amber-50 p-6" role="alert">
        <AlertCircle aria-hidden="true" className="size-5 text-amber-700" />
        <h1 className="mt-3 font-semibold text-amber-950">Settings are unavailable</h1>
        <p className="mt-2 text-sm text-amber-900">The workspace service could not verify your session. Please try again later.</p>
      </section>
    );
  }
  return <SettingsManager user={result.user} />;
}
