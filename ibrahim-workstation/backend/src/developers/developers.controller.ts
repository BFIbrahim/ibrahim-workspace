import { BadRequestException, Body, Controller, Get, HttpCode, Param, Patch, Post, Query, Req } from "@nestjs/common";
import { Roles } from "../auth/auth.decorators.js";
import type { AuthRequest } from "../auth/auth.types.js";
import {
  developerCreateSchema,
  developerHistoryQuerySchema,
  developerIdSchema,
  developerListQuerySchema,
  developerUpdateSchema,
} from "../validators/developer.schemas.js";
import { DevelopersService } from "./developers.service.js";

@Controller("developers")
@Roles("ADMIN", "MANAGER")
export class DevelopersController {
  constructor(private readonly developers: DevelopersService) {}

  @Get()
  list(@Query() query: Record<string, unknown>) {
    const parsed = developerListQuerySchema.safeParse(query);
    if (!parsed.success) throw new BadRequestException("Invalid developer filters.");
    return this.developers.list(parsed.data);
  }

  @Post()
  create(@Body() body: unknown, @Req() request: AuthRequest) {
    const parsed = developerCreateSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException("Invalid developer data.");
    if (!request.user) throw new BadRequestException("Authenticated actor is required.");
    return this.developers.create(parsed.data, request.user.id);
  }

  @Get(":id")
  detail(@Param("id") id: string) {
    const parsed = developerIdSchema.safeParse(id);
    if (!parsed.success) throw new BadRequestException("Invalid developer identifier.");
    return this.developers.detail(parsed.data);
  }

  @Patch(":id")
  update(@Param("id") id: string, @Body() body: unknown) {
    const developerId = developerIdSchema.safeParse(id);
    const parsed = developerUpdateSchema.safeParse(body);
    if (!developerId.success || !parsed.success) throw new BadRequestException("Invalid developer update.");
    return this.developers.update(developerId.data, parsed.data);
  }

  @Get(":id/assignment-history")
  history(@Param("id") id: string, @Query() query: Record<string, unknown>) {
    const developerId = developerIdSchema.safeParse(id);
    const parsed = developerHistoryQuerySchema.safeParse(query);
    if (!developerId.success || !parsed.success) throw new BadRequestException("Invalid assignment history request.");
    return this.developers.history(developerId.data, parsed.data);
  }

  @Post(":id/deactivate")
  @HttpCode(200)
  deactivate(@Param("id") id: string, @Req() request: AuthRequest) {
    return this.changeState(id, request, "deactivate");
  }

  @Post(":id/reactivate")
  @HttpCode(200)
  reactivate(@Param("id") id: string, @Req() request: AuthRequest) {
    return this.changeState(id, request, "reactivate");
  }

  @Post(":id/archive")
  @HttpCode(200)
  archive(@Param("id") id: string, @Req() request: AuthRequest) {
    return this.changeState(id, request, "archive");
  }

  @Post(":id/restore")
  @HttpCode(200)
  restore(@Param("id") id: string, @Req() request: AuthRequest) {
    return this.changeState(id, request, "restore");
  }

  private changeState(id: string, request: AuthRequest, action: "deactivate" | "reactivate" | "archive" | "restore") {
    const parsed = developerIdSchema.safeParse(id);
    if (!parsed.success) throw new BadRequestException("Invalid developer identifier.");
    if (!request.user) throw new BadRequestException("Authenticated actor is required.");
    return this.developers.changeState(parsed.data, request.user.id, action);
  }
}
