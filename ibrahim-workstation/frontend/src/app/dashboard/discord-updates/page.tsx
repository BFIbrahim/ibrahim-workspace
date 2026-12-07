import { AlertCircle } from "lucide-react";
import { redirect } from "next/navigation";
import { DiscordUpdatesManager } from "@/components/discord-updates-manager";
import { getCurrentUser } from "@/lib/auth";
import { getWorkspaceTimeZone } from "@/lib/workspace-settings";

function workspaceDate(timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const year = parts.find(part => part.type === "year")?.value;
  const month = parts.find(part => part.type === "month")?.value;
  const day = parts.find(part => part.type === "day")?.value;
  if (!year || !month || !day) throw new Error("Could not determine the current work date.");
  return `${year}-${month}-${day}`;
}

export default async function DiscordUpdatesPage() {
  const result = await getCurrentUser();
  if (result.kind === "unauthenticated") redirect("/login");
  const timeZone = await getWorkspaceTimeZone();
  if (result.kind === "unavailable") {
    return (
      <section className="rounded-xl border border-amber-200 bg-amber-50 p-6" role="alert">
        <AlertCircle aria-hidden="true" className="size-5 text-amber-700" />
        <h1 className="mt-3 font-semibold text-amber-950">Discord Updates are unavailable</h1>
        <p className="mt-2 text-sm text-amber-900">The workspace service could not verify your session. Please try again later.</p>
      </section>
    );
  }
  if (!timeZone) {
    return <section className="rounded-xl border border-amber-200 bg-amber-50 p-6" role="alert"><AlertCircle aria-hidden="true" className="size-5 text-amber-700" /><h1 className="mt-3 font-semibold text-amber-950">Workspace timezone is unavailable</h1><p className="mt-2 text-sm text-amber-900">Please check the settings service and try again.</p></section>;
  }
  return <DiscordUpdatesManager initialDate={workspaceDate(timeZone)} timeZone={timeZone} userName={result.user.name} />;
}
