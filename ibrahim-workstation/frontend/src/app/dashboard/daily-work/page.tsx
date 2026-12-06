import { AlertCircle } from "lucide-react";
import { redirect } from "next/navigation";
import { DailyWorkPlanner } from "@/components/daily-work-planner";
import { getDailyWork } from "@/lib/daily-work";

function workspaceDate() {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Dhaka",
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

function isValidDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export default async function DailyWorkPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const query = await searchParams;
  const selectedDate = query.date && isValidDate(query.date) ? query.date : workspaceDate();
  const result = await getDailyWork(selectedDate);
  if (result.kind === "unauthenticated") redirect("/login");
  if (result.kind === "forbidden") {
    return <section className="rounded-xl border bg-card p-6"><h1 className="font-semibold">Access unavailable</h1><p className="mt-2 text-sm text-muted-foreground">Your account cannot access this daily work record.</p></section>;
  }
  if (result.kind === "unavailable") {
    return <section className="rounded-xl border border-amber-200 bg-amber-50 p-6" role="alert"><AlertCircle aria-hidden="true" className="size-5 text-amber-700" /><h1 className="mt-3 font-semibold text-amber-950">Daily work could not be loaded</h1><p className="mt-2 text-sm text-amber-900">The saved planner is temporarily unavailable, or the selected date is in the future. Please check the date and try again.</p></section>;
  }
  return <DailyWorkPlanner data={result.data} />;
}
