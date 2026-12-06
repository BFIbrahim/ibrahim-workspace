import { z } from "zod";

const requiredName = z.string().trim().min(1).max(150);
const emailAddress = z.string().trim().max(254).email().transform(value => value.toLowerCase()).nullable();
const optionalText = (maximum: number) => z.string().trim().max(maximum).nullable();

export const developerCreateSchema = z.object({
  name: requiredName,
  email: emailAddress.optional(),
  contactInformation: optionalText(2000).optional(),
  internalNotes: optionalText(10000).optional(),
}).strict();

export const developerUpdateSchema = z.object({
  name: requiredName.optional(),
  email: emailAddress.optional(),
  contactInformation: optionalText(2000).optional(),
  internalNotes: optionalText(10000).optional(),
}).strict().refine(developer => Object.keys(developer).length > 0, "Provide at least one developer field to update.");

export const developerListQuerySchema = z.object({
  search: z.string().trim().max(100).default(""),
  status: z.enum(["active", "inactive", "all"]).default("active"),
  archived: z.enum(["active", "archived", "all"]).default("active"),
  page: z.coerce.number().int().min(1).max(1000).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
}).strict();

export const developerHistoryQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(1000).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
}).strict();

export const developerIdSchema = z.uuid();

export const assignDeveloperSchema = z.object({
  developerId: developerIdSchema,
}).strict();

export type DeveloperCreateInput = z.infer<typeof developerCreateSchema>;
export type DeveloperUpdateInput = z.infer<typeof developerUpdateSchema>;
export type DeveloperListQuery = z.infer<typeof developerListQuerySchema>;
export type DeveloperHistoryQuery = z.infer<typeof developerHistoryQuerySchema>;
