import { z } from "zod";

const workDate = z.iso.date().transform(value => new Date(`${value}T00:00:00.000Z`));
const updateKind = z.enum(["START_OF_DAY", "END_OF_DAY"]);

export const discordUpdatesQuerySchema = z.object({ date: workDate }).strict();
export const discordSendSchema = z.object({
  date: workDate,
  kind: updateKind,
  content: z.string().trim().min(1).max(2000),
}).strict();
export const discordReconcileSchema = z.object({
  outcome: z.enum(["VERIFIED_DELIVERED", "VERIFIED_NOT_DELIVERED"]),
}).strict();
export const discordUpdateIdSchema = z.uuid();

export type DiscordUpdateKind = z.infer<typeof updateKind>;
export type DiscordReconcileOutcome = z.infer<typeof discordReconcileSchema>["outcome"];
