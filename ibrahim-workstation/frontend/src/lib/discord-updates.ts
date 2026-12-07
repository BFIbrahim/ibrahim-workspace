export type DiscordUpdateKind = "START_OF_DAY" | "END_OF_DAY";
export type DiscordDeliveryStatus = "PENDING" | "SENT" | "FAILED";

export interface DiscordDeliveryAttempt {
  id: string;
  attemptNumber: number;
  status: DiscordDeliveryStatus;
  startedAt: string;
  finishedAt: string | null;
  httpStatus: number | null;
  errorCode: string | null;
  errorMessage: string | null;
  uncertainDelivery: boolean;
}

export interface DiscordUpdate {
  id: string;
  kind: DiscordUpdateKind;
  content: string;
  status: DiscordDeliveryStatus;
  sentAt: string | null;
  lastAttemptAt: string | null;
  errorCode: string | null;
  errorMessage: string | null;
  uncertainDelivery: boolean;
  updatedAt: string;
  canReconcile: boolean;
  attempts: DiscordDeliveryAttempt[];
}

export interface DiscordUpdatesData {
  date: string;
  today: string;
  webhookConfigured: boolean;
  webhookConfigKey: string;
  log: { id: string; status: "OPEN" | "ENDED" } | null;
  previews: Record<DiscordUpdateKind, string | null>;
  updates: DiscordUpdate[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isNullableString(value: unknown): value is string | null {
  return typeof value === "string" || value === null;
}

function isAttempt(value: unknown): value is DiscordDeliveryAttempt {
  return isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.attemptNumber === "number" &&
    ["PENDING", "SENT", "FAILED"].includes(String(value.status)) &&
    typeof value.startedAt === "string" &&
    isNullableString(value.finishedAt) &&
    (typeof value.httpStatus === "number" || value.httpStatus === null) &&
    isNullableString(value.errorCode) &&
    isNullableString(value.errorMessage) &&
    typeof value.uncertainDelivery === "boolean";
}

function isUpdate(value: unknown): value is DiscordUpdate {
  return isRecord(value) &&
    typeof value.id === "string" &&
    (value.kind === "START_OF_DAY" || value.kind === "END_OF_DAY") &&
    typeof value.content === "string" &&
    ["PENDING", "SENT", "FAILED"].includes(String(value.status)) &&
    isNullableString(value.sentAt) &&
    isNullableString(value.lastAttemptAt) &&
    isNullableString(value.errorCode) &&
    isNullableString(value.errorMessage) &&
    typeof value.uncertainDelivery === "boolean" &&
    typeof value.updatedAt === "string" &&
    typeof value.canReconcile === "boolean" &&
    Array.isArray(value.attempts) &&
    value.attempts.every(isAttempt);
}

export function isDiscordUpdatesData(value: unknown): value is DiscordUpdatesData {
  return isRecord(value) &&
    typeof value.date === "string" &&
    typeof value.today === "string" &&
    typeof value.webhookConfigured === "boolean" &&
    typeof value.webhookConfigKey === "string" &&
    (value.log === null ||
      (isRecord(value.log) &&
        typeof value.log.id === "string" &&
        (value.log.status === "OPEN" || value.log.status === "ENDED"))) &&
    isRecord(value.previews) &&
    (typeof value.previews.START_OF_DAY === "string" || value.previews.START_OF_DAY === null) &&
    (typeof value.previews.END_OF_DAY === "string" || value.previews.END_OF_DAY === null) &&
    Array.isArray(value.updates) &&
    value.updates.every(isUpdate);
}

export function isDiscordSendResult(value: unknown): value is {
  delivered: boolean;
  uncertain: boolean;
  message: string;
  updateId: string;
  status: DiscordDeliveryStatus;
} {
  return isRecord(value) &&
    typeof value.delivered === "boolean" &&
    typeof value.uncertain === "boolean" &&
    typeof value.message === "string" &&
    typeof value.updateId === "string" &&
    ["PENDING", "SENT", "FAILED"].includes(String(value.status));
}
