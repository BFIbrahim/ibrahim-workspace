import { z } from "zod";

const dateOnly = z.iso.date().transform(value => new Date(`${value}T00:00:00.000Z`));
const optionalText = (maximum: number) => z.string().trim().max(maximum).nullable();
const requiredText = (maximum: number) => z.string().trim().min(1).max(maximum);
const rating = z.number().int().min(1).max(5);

export const performanceOptionsQuerySchema = z.object({
  date: z.iso.date().optional(),
}).strict();

export const performanceListQuerySchema = z.object({
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional(),
  developerId: z.uuid().optional(),
  page: z.coerce.number().int().min(1).max(1000).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
}).strict();

export const performanceCreateSchema = z.object({
  developerId: z.uuid(),
  projectId: z.uuid().nullable().optional(),
  evaluationDate: dateOnly,
  goodPoints: optionalText(5000).optional(),
  improvementAreas: optionalText(5000).optional(),
  workQuality: optionalText(5000).optional(),
  communicationQuality: optionalText(5000).optional(),
  taskCompletion: optionalText(5000).optional(),
  overallObservation: requiredText(10000),
  rating: rating.optional(),
}).strict();

export const performanceUpdateSchema = z.object({
  developerId: z.uuid().optional(),
  projectId: z.uuid().nullable().optional(),
  evaluationDate: dateOnly.optional(),
  goodPoints: optionalText(5000).optional(),
  improvementAreas: optionalText(5000).optional(),
  workQuality: optionalText(5000).optional(),
  communicationQuality: optionalText(5000).optional(),
  taskCompletion: optionalText(5000).optional(),
  overallObservation: requiredText(10000).optional(),
  rating: rating.nullable().optional(),
}).strict().refine(value => Object.keys(value).length > 0, "Provide at least one evaluation field to update.");

export const performanceEvaluationIdSchema = z.uuid();

export type PerformanceOptionsQuery = z.infer<typeof performanceOptionsQuerySchema>;
export type PerformanceListQuery = z.infer<typeof performanceListQuerySchema>;
export type PerformanceCreateInput = z.infer<typeof performanceCreateSchema>;
export type PerformanceUpdateInput = z.infer<typeof performanceUpdateSchema>;
