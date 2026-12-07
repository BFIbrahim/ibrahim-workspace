import { z } from "zod";

const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);

export const reportMonthSchema = z.object({ month }).strict();
export const developerReportSchema = z.object({
  month,
  developerId: z.uuid(),
}).strict();
export const projectReportSchema = z.object({
  month,
  projectId: z.uuid(),
}).strict();

export type ReportMonthQuery = z.infer<typeof reportMonthSchema>;
export type DeveloperReportQuery = z.infer<typeof developerReportSchema>;
export type ProjectReportQuery = z.infer<typeof projectReportSchema>;
