export const WORKSPACE_TIME_ZONE = "Asia/Dhaka";

export function getWorkspaceWorkDate(now = new Date(), timeZone = WORKSPACE_TIME_ZONE) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const value = (type: Intl.DateTimeFormatPartTypes) => parts.find(part => part.type === type)?.value;
  const year = value("year");
  const month = value("month");
  const day = value("day");
  if (!year || !month || !day) throw new Error("Could not determine the workspace date.");
  return new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
}

export function formatWorkspaceDate(value: Date) {
  return value.toISOString().slice(0, 10);
}
