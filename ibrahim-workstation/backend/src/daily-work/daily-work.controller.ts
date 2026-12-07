import { BadRequestException, Body, Controller, Get, HttpCode, Param, Patch, Post, Query, Req } from "@nestjs/common";
import type { AuthRequest } from "../auth/auth.types.js";
import { getWorkspaceWorkDate } from "../lib/workspace-date.js";
import { SettingsService } from "../settings/settings.service.js";
import {
  carryForwardSchema,
  dailyTaskCreateSchema,
  dailyTaskIdSchema,
  dailyTaskUpdateSchema,
  dailyWorkDateSchema,
  dailyWorkEndSchema,
  dailyWorkPlanSchema,
  dailyWorkQuerySchema,
} from "../validators/daily-work.schemas.js";
import { DailyWorkService } from "./daily-work.service.js";

@Controller("daily-work")
export class DailyWorkController {
  constructor(
    private readonly dailyWork: DailyWorkService,
    private readonly settings: SettingsService,
  ) {}

  @Get()
  async getDay(@Query() query: Record<string, unknown>, @Req() request: AuthRequest) {
    const parsed = dailyWorkQuerySchema.safeParse(query);
    if (!parsed.success) throw new BadRequestException("Invalid daily work date.");
    if (!request.user) throw new BadRequestException("Authenticated user is required.");
    const timeZone = await this.settings.workspaceTimeZone();
    const workDate = parsed.data.date
      ? this.parseDate(parsed.data.date)
      : getWorkspaceWorkDate(new Date(), timeZone);
    return this.dailyWork.getDay(request.user, workDate, timeZone);
  }

  @Post("start")
  start(@Req() request: AuthRequest) {
    if (!request.user) throw new BadRequestException("Authenticated user is required.");
    return this.dailyWork.start(request.user);
  }

  @Patch(":workDate/plan")
  updatePlan(@Param("workDate") date: string, @Body() body: unknown, @Req() request: AuthRequest) {
    const workDate = this.parseDate(date);
    const parsed = dailyWorkPlanSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException("Invalid daily plan.");
    if (!request.user) throw new BadRequestException("Authenticated user is required.");
    return this.dailyWork.updatePlan(request.user, workDate, parsed.data);
  }

  @Post(":workDate/tasks")
  createTask(@Param("workDate") date: string, @Body() body: unknown, @Req() request: AuthRequest) {
    const workDate = this.parseDate(date);
    const parsed = dailyTaskCreateSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException("Invalid daily task.");
    if (!request.user) throw new BadRequestException("Authenticated user is required.");
    return this.dailyWork.createTask(request.user, workDate, parsed.data);
  }

  @Patch(":workDate/tasks/:taskId")
  updateTask(@Param("workDate") date: string, @Param("taskId") taskId: string, @Body() body: unknown, @Req() request: AuthRequest) {
    const workDate = this.parseDate(date);
    const parsedId = dailyTaskIdSchema.safeParse(taskId);
    const parsed = dailyTaskUpdateSchema.safeParse(body);
    if (!parsedId.success || !parsed.success) throw new BadRequestException("Invalid daily task update.");
    if (!request.user) throw new BadRequestException("Authenticated user is required.");
    return this.dailyWork.updateTask(request.user, workDate, parsedId.data, parsed.data);
  }

  @Post(":workDate/carry-forward")
  carryForward(@Param("workDate") date: string, @Body() body: unknown, @Req() request: AuthRequest) {
    const workDate = this.parseDate(date);
    const parsed = carryForwardSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException("Invalid task carry-forward request.");
    if (!request.user) throw new BadRequestException("Authenticated user is required.");
    return this.dailyWork.carryForward(request.user, workDate, parsed.data.taskId);
  }

  @Post(":workDate/end")
  @HttpCode(200)
  end(@Param("workDate") date: string, @Body() body: unknown, @Req() request: AuthRequest) {
    const workDate = this.parseDate(date);
    const parsed = dailyWorkEndSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException("Invalid end-of-day summary.");
    if (!request.user) throw new BadRequestException("Authenticated user is required.");
    return this.dailyWork.end(request.user, workDate, parsed.data);
  }

  private parseDate(value: string) {
    const parsed = dailyWorkDateSchema.safeParse(value);
    if (!parsed.success) throw new BadRequestException("Invalid daily work date.");
    return parsed.data;
  }
}
