import { Controller, Get, UnauthorizedException, Req } from "@nestjs/common";
import type { AuthRequest } from "../auth/auth.types.js";
import { DashboardService } from "./dashboard.service.js";

@Controller("dashboard")
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get("overview")
  getOverview(@Req() request: AuthRequest) {
    if (!request.user) throw new UnauthorizedException("Authentication required.");
    return this.dashboard.getOverview(request.user);
  }
}
