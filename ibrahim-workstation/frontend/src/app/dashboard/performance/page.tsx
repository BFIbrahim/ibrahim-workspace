import { AlertCircle } from "lucide-react";
import { redirect } from "next/navigation";
import { PerformanceManager } from "@/components/performance-manager";
import { getPerformanceList, getPerformanceOptions } from "@/lib/performance";
import { getWorkspaceTimeZone } from "@/lib/workspace-settings";

function workspaceDate(timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const value = (type: Intl.DateTimeFormatPartTypes) => parts.find(part => part.type === type)?.value;
  const year = value("year");
  const month = value("month");
  const day = value("day");
  if (!year || !month || !day) throw new Error("Could not determine today's work date.");
  return `${year}-${month}-${day}`;
}

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function isValidMonth(value: string | undefined): value is string {
  return Boolean(value && /^\d{4}-(0[1-9]|1[0-2])$/.test(value));
}

function isUuid(value: string | undefined): value is string {
  return Boolean(value && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value));
}

export default async function PerformancePage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const query = await searchParams;
  const timeZone = await getWorkspaceTimeZone();
  if (!timeZone) {
    return <section className="rounded-xl border border-amber-200 bg-amber-50 p-6" role="alert"><AlertCircle aria-hidden="true" className="size-5 text-amber-700" /><h1 className="mt-3 font-semibold text-amber-950">Workspace timezone is unavailable</h1><p className="mt-2 text-sm text-amber-900">Please check the settings service and try again.</p></section>;
  }
  const today = workspaceDate(timeZone);
  const monthValue = first(query.month);
  const month = isValidMonth(monthValue) ? monthValue : today.slice(0, 7);
  const selectedDeveloper = first(query.developerId);
  const developerId = isUuid(selectedDeveloper) ? selectedDeveloper : "";
  const rawPage = Number(first(query.page) ?? "1");
  const page = Number.isInteger(rawPage) && rawPage > 0 && rawPage <= 1000 ? rawPage : 1;
  const [listResult, optionsResult] = await Promise.all([
    getPerformanceList(month, developerId, page),
    getPerformanceOptions(today),
  ]);
  if (listResult.kind === "unauthenticated") redirect("/login");
  if (listResult.kind === "forbidden") {
    return <section className="rounded-xl border bg-card p-6"><h1 className="font-semibold">Access unavailable</h1><p className="mt-2 text-sm text-muted-foreground">Developer performance is available to administrators and managers.</p></section>;
  }
  if (listResult.kind !== "ok") {
    return <section className="rounded-xl border border-amber-200 bg-amber-50 p-6" role="alert"><AlertCircle aria-hidden="true" className="size-5 text-amber-700" /><h1 className="mt-3 font-semibold text-amber-950">Performance records could not be loaded</h1><p className="mt-2 text-sm text-amber-900">The performance service is temporarily unavailable. Please try again later.</p></section>;
  }
  if (optionsResult.kind === "unauthenticated") redirect("/login");

  return (
    <PerformanceManager
      data={listResult.data}
      initialOptions={optionsResult.kind === "ok" ? optionsResult.data : null}
      month={month}
      page={page}
      selectedDeveloperId={developerId}
      today={today}
    />
  );
}
