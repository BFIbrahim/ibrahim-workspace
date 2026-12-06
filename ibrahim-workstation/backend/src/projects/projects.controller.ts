import { BadRequestException, Body, Controller, Get, HttpCode, Param, Patch, Post, Query, Req } from "@nestjs/common";
import { Roles } from "../auth/auth.decorators.js";
import type { AuthRequest } from "../auth/auth.types.js";
import {
  projectCreateSchema,
  projectHistoryQuerySchema,
  projectIdSchema,
  projectListQuerySchema,
  projectUpdateSchema,
} from "../validators/project.schemas.js";
import { ProjectsService } from "./projects.service.js";

@Controller("projects")
@Roles("ADMIN", "MANAGER")
export class ProjectsController {
  constructor(private readonly projects: ProjectsService) {}

  @Get()
  list(@Query() query: Record<string, unknown>) {
    const parsed = projectListQuerySchema.safeParse(query);
    if (!parsed.success) throw new BadRequestException("Invalid project filters.");
    return this.projects.list(parsed.data);
  }

  @Get(":id")
  detail(@Param("id") id: string, @Query() query: Record<string, unknown>) {
    const projectId = projectIdSchema.safeParse(id);
    const history = projectHistoryQuerySchema.safeParse(query);
    if (!projectId.success || !history.success) throw new BadRequestException("Invalid project request.");
    return this.projects.detail(projectId.data, history.data);
  }

  @Post()
  create(@Body() body: unknown, @Req() request: AuthRequest) {
    const parsed = projectCreateSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException("Invalid project data.");
    if (!request.user) throw new BadRequestException("Authenticated actor is required.");
    return this.projects.create(parsed.data, request.user.id);
  }

  @Patch(":id")
  update(@Param("id") id: string, @Body() body: unknown, @Req() request: AuthRequest) {
    const projectId = projectIdSchema.safeParse(id);
    const parsed = projectUpdateSchema.safeParse(body);
    if (!projectId.success || !parsed.success) throw new BadRequestException("Invalid project update.");
    if (!request.user) throw new BadRequestException("Authenticated actor is required.");
    return this.projects.update(projectId.data, parsed.data, request.user.id);
  }

  @Post(":id/archive")
  @HttpCode(200)
  archive(@Param("id") id: string, @Req() request: AuthRequest) {
    const projectId = projectIdSchema.safeParse(id);
    if (!projectId.success) throw new BadRequestException("Invalid project identifier.");
    if (!request.user) throw new BadRequestException("Authenticated actor is required.");
    return this.projects.archive(projectId.data, request.user.id);
  }

  @Post(":id/restore")
  @HttpCode(200)
  restore(@Param("id") id: string, @Req() request: AuthRequest) {
    const projectId = projectIdSchema.safeParse(id);
    if (!projectId.success) throw new BadRequestException("Invalid project identifier.");
    if (!request.user) throw new BadRequestException("Authenticated actor is required.");
    return this.projects.restore(projectId.data, request.user.id);
  }
}
