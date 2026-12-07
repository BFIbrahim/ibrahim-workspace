import { BadRequestException, Body, Controller, Get, Param, Patch, Post, Query, Req } from "@nestjs/common";
import { Roles } from "../auth/auth.decorators.js";
import type { AuthRequest } from "../auth/auth.types.js";
import {
  performanceCreateSchema,
  performanceEvaluationIdSchema,
  performanceListQuerySchema,
  performanceOptionsQuerySchema,
  performanceUpdateSchema,
} from "../validators/performance.schemas.js";
import { PerformanceService } from "./performance.service.js";

@Controller("performance")
@Roles("ADMIN", "MANAGER")
export class PerformanceController {
  constructor(private readonly performance: PerformanceService) {}

  @Get()
  list(@Query() query: Record<string, unknown>) {
    const parsed = performanceListQuerySchema.safeParse(query);
    if (!parsed.success) throw new BadRequestException("Invalid performance filters.");
    return this.performance.list(parsed.data);
  }

  @Get("options")
  options(@Query() query: Record<string, unknown>) {
    const parsed = performanceOptionsQuerySchema.safeParse(query);
    if (!parsed.success) throw new BadRequestException("Invalid performance date.");
    const date = parsed.data.date ? new Date(`${parsed.data.date}T00:00:00.000Z`) : undefined;
    return this.performance.options(date);
  }

  @Post()
  create(@Body() body: unknown, @Req() request: AuthRequest) {
    const parsed = performanceCreateSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException("Invalid developer evaluation.");
    if (!request.user) throw new BadRequestException("Authenticated evaluator is required.");
    return this.performance.create(parsed.data, request.user);
  }

  @Patch(":id")
  update(@Param("id") id: string, @Body() body: unknown, @Req() request: AuthRequest) {
    const evaluationId = performanceEvaluationIdSchema.safeParse(id);
    const parsed = performanceUpdateSchema.safeParse(body);
    if (!evaluationId.success || !parsed.success) throw new BadRequestException("Invalid evaluation update.");
    if (!request.user) throw new BadRequestException("Authenticated evaluator is required.");
    return this.performance.update(evaluationId.data, parsed.data, request.user);
  }

  @Get(":id/revisions")
  revisions(@Param("id") id: string) {
    const evaluationId = performanceEvaluationIdSchema.safeParse(id);
    if (!evaluationId.success) throw new BadRequestException("Invalid evaluation identifier.");
    return this.performance.revisions(evaluationId.data);
  }
}
