import { z } from "zod";

const emailSchema = z.string().trim().toLowerCase().email().max(254);
const nameSchema = z.string().trim().min(1).max(150);
const passwordSchema = z.string().min(15).max(128);
const roleSchema = z.enum(["ADMIN", "MANAGER", "MEMBER"]);

function isTimeZone(value: string) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch (error) {
    if (error instanceof RangeError) return false;
    throw error;
  }
}

export const profileUpdateSchema = z.object({
  name: nameSchema.optional(),
  email: emailSchema.optional(),
}).strict().refine(value => Object.keys(value).length > 0);

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: passwordSchema,
}).strict();

export const workspaceSettingsSchema = z.object({
  timeZone: z.string().trim().min(1).max(100).refine(isTimeZone, "Invalid IANA time zone."),
}).strict();

export const accountIdSchema = z.string().uuid();

export const createAccountSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  password: passwordSchema,
  role: roleSchema.default("MEMBER"),
}).strict();

export const accountUpdateSchema = z.object({
  name: nameSchema.optional(),
  email: emailSchema.optional(),
  role: roleSchema.optional(),
  isActive: z.boolean().optional(),
}).strict().refine(value => Object.keys(value).length > 0);

export const accountPasswordResetSchema = z.object({
  password: passwordSchema,
}).strict();

export type ProfileUpdateInput = z.infer<typeof profileUpdateSchema>;
export type WorkspaceSettingsInput = z.infer<typeof workspaceSettingsSchema>;
export type CreateAccountInput = z.infer<typeof createAccountSchema>;
export type AccountUpdateInput = z.infer<typeof accountUpdateSchema>;
