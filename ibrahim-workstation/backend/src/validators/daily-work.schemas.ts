import { z } from "zod";

const optionalText = (maximum: number) => z.string().trim().max(maximum).nullable();
const dateOnly = z.iso.date().transform(value => new Date(`${value}T00:00:00.000Z`));
const priorities = ["LOW", "MEDIUM", "HIGH", "URGENT"] as const;
const taskStatuses = ["NOT_STARTED", "IN_PROGRESS", "COMPLETED", "BLOCKED"] as const;

export const dailyWorkQuerySchema = z.object({
  date: z.iso.date().optional(),
}).strict();

export const dailyWorkDateSchema = dateOnly;

export const dailyWorkPlanSchema = z.object({
  workPlan: optionalText(10000).optional(),
  pendingClientMessages: optionalText(5000).optional(),
  followUpTasks: optionalText(5000).optional(),
  importantNotes: optionalText(10000).optional(),
}).strict().refine(value => Object.keys(value).length > 0, "Provide at least one daily plan field.");

export const dailyTaskCreateSchema = z.object({
  title: z.string().trim().min(1).max(250),
  description: optionalText(5000).optional(),
  priority: z.enum(priorities).default("MEDIUM"),
  dueDate: dateOnly.nullable().optional(),
}).strict();

export const dailyTaskUpdateSchema = z.object({
  title: z.string().trim().min(1).max(250).optional(),
  description: optionalText(5000).optional(),
  status: z.enum(taskStatuses).optional(),
  priority: z.enum(priorities).optional(),
  progressNote: z.string().trim().min(1).max(2000).optional(),
  blockedReason: optionalText(2000).optional(),
  dueDate: dateOnly.nullable().optional(),
}).strict().refine(value => Object.keys(value).length > 0, "Provide at least one task field to update.");

export const dailyWorkEndSchema = z.object({
  problemsFaced: optionalText(5000).optional(),
  clientCommunicationSummary: optionalText(5000).optional(),
  developerUpdates: optionalText(5000).optional(),
  tomorrowPlan: optionalText(10000).optional(),
}).strict();

export const carryForwardSchema = z.object({
  taskId: z.uuid(),
}).strict();

export const dailyTaskIdSchema = z.uuid();

export type DailyWorkPlanInput = z.infer<typeof dailyWorkPlanSchema>;
export type DailyTaskCreateInput = z.infer<typeof dailyTaskCreateSchema>;
export type DailyTaskUpdateInput = z.infer<typeof dailyTaskUpdateSchema>;
export type DailyWorkEndInput = z.infer<typeof dailyWorkEndSchema>;
