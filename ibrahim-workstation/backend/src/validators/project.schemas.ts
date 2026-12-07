import { z } from "zod";

const projectStatuses = ["NOT_STARTED", "IN_PROGRESS", "ON_HOLD", "COMPLETED", "CANCELLED"] as const;
const priorities = ["LOW", "MEDIUM", "HIGH", "URGENT"] as const;
const clientStatuses = ["NO_ACTION_REQUIRED", "AWAITING_CLIENT", "ACTION_REQUIRED", "RESOLVED"] as const;

const dateOnly = z.iso.date().transform(value => new Date(`${value}T00:00:00.000Z`));
const websiteUrl = z.string().trim().max(2048).url()
  .refine(value => /^https?:\/\//i.test(value), "Website URL must use HTTP or HTTPS.")
  .nullable();
const requiredText = (maximum: number) => z.string().trim().min(1).max(maximum);
const optionalText = (maximum: number) => z.string().trim().max(maximum).nullable();

export const projectCreateSchema = z.object({
  name: requiredText(200),
  clientName: requiredText(200),
  websiteUrl: websiteUrl.optional(),
  description: optionalText(10000).optional(),
  status: z.enum(projectStatuses).default("NOT_STARTED"),
  priority: z.enum(priorities).default("MEDIUM"),
  startDate: dateOnly.nullable().optional(),
  deadline: dateOnly.nullable().optional(),
  progress: z.number().int().min(0).max(100).default(0),
  nextAction: optionalText(2000).optional(),
  clientStatus: z.enum(clientStatuses).default("NO_ACTION_REQUIRED"),
  internalNotes: optionalText(10000).optional(),
  excludeFromDeveloperFeedback: z.boolean().default(false),
}).strict().superRefine((project, context) => {
  if (project.startDate && project.deadline && project.deadline < project.startDate) {
    context.addIssue({ code: "custom", path: ["deadline"], message: "Deadline cannot be before the start date." });
  }
});

export const projectUpdateSchema = z.object({
  name: requiredText(200).optional(),
  clientName: requiredText(200).optional(),
  websiteUrl: websiteUrl.optional(),
  description: optionalText(10000).optional(),
  status: z.enum(projectStatuses).optional(),
  priority: z.enum(priorities).optional(),
  startDate: dateOnly.nullable().optional(),
  deadline: dateOnly.nullable().optional(),
  progress: z.number().int().min(0).max(100).optional(),
  nextAction: optionalText(2000).optional(),
  clientStatus: z.enum(clientStatuses).optional(),
  internalNotes: optionalText(10000).optional(),
  excludeFromDeveloperFeedback: z.boolean().optional(),
}).strict().refine(project => Object.keys(project).length > 0, "Provide at least one project field to update.");

export const projectListQuerySchema = z.object({
  search: z.string().trim().max(100).default(""),
  status: z.enum(projectStatuses).optional(),
  priority: z.enum(priorities).optional(),
  clientStatus: z.enum(clientStatuses).optional(),
  archived: z.enum(["active", "archived", "all"]).default("active"),
  page: z.coerce.number().int().min(1).max(1000).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
}).strict();

export const projectHistoryQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(1000).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
}).strict();

export const projectIdSchema = z.uuid();

export type ProjectCreateInput = z.infer<typeof projectCreateSchema>;
export type ProjectUpdateInput = z.infer<typeof projectUpdateSchema>;
export type ProjectListQuery = z.infer<typeof projectListQuerySchema>;
export type ProjectHistoryQuery = z.infer<typeof projectHistoryQuerySchema>;
