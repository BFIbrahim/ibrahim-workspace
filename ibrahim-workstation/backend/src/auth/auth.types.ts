import type { Request } from "express";
import type { UserRole } from "../generated/prisma/enums.js";

export interface AuthUser { id: string; name: string; email: string; role: UserRole }
export interface AuthRequest extends Request { user?: AuthUser }

declare module "express-session" {
  interface SessionData {
    userId?: string;
    authenticatedAt?: number;
    csrfToken?: string;
  }
}
