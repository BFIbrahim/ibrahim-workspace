import { SetMetadata } from "@nestjs/common";
import type { UserRole } from "../generated/prisma/enums.js";

export const PUBLIC_ROUTE = "auth:public";
export const REQUIRED_ROLES = "auth:roles";
export const Public = () => SetMetadata(PUBLIC_ROUTE, true);
export const Roles = (...roles: UserRole[]) => SetMetadata(REQUIRED_ROLES, roles);
