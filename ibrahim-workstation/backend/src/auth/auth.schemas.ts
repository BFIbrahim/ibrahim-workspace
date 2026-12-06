import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(1).max(128),
}).strict();

export const adminSchema = loginSchema.extend({
  name: z.string().trim().min(1).max(150),
  password: z.string().min(15).max(128),
});

export const adminPasswordResetSchema = loginSchema.pick({ email: true, password: true }).extend({
  password: z.string().min(15).max(128),
}).strict();

export type LoginInput = z.infer<typeof loginSchema>;
