import { BadRequestException, Controller, Get, Query, Req } from "@nestjs/common";
import { Roles } from "../auth/auth.decorators.js";
import type { AuthRequest, AuthUser } from "../auth/auth.types.js";
import {
  developerReportSchema,
  projectReportSchema,
  reportMonthSchema,
} from "../validators/reports.schemas.js";
import { ReportsService } from "./reports.service.js";

function requireUser(request: AuthRequest): AuthUser {
  if (!request.user) throw new BadRequestException("Authenticated user is required.");
  return request.user;
}

@Controller("reports")
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get("options")
  @Roles("ADMIN", "MANAGER")
  options() {
    return this.reports.options();
  }

  @Get("monthly-summary")
  monthlySummary(@Query() query: Record<string, unknown>, @Req() request: AuthRequest) {
    const parsed = reportMonthSchema.safeParse(query);
    if (!parsed.success) throw new BadRequestException("Invalid report month.");
    return this.reports.monthlySummary(requireUser(request), parsed.data.month);
  }

  @Get("my-work")
  myWork(@Query() query: Record<string, unknown>, @Req() request: AuthRequest) {
    const parsed = reportMonthSchema.safeParse(query);
    if (!parsed.success) throw new BadRequestException("Invalid report month.");
    return this.reports.myWork(requireUser(request), parsed.data.month);
  }

  @Get("developer-performance")
  @Roles("ADMIN", "MANAGER")
  developerPerformance(@Query() query: Record<string, unknown>) {
    const parsed = developerReportSchema.safeParse(query);
    if (!parsed.success) throw new BadRequestException("Invalid developer report request.");
    return this.reports.developerPerformance(parsed.data.developerId, parsed.data.month);
  }

  @Get("project")
  @Roles("ADMIN", "MANAGER")
  projectReport(@Query() query: Record<string, unknown>) {
    const parsed = projectReportSchema.safeParse(query);
    if (!parsed.success) throw new BadRequestException("Invalid project report request.");
    return this.reports.projectReport(parsed.data.projectId, parsed.data.month);
  }
}
