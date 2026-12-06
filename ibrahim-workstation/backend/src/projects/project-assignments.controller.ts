import { BadRequestException, Body, Controller, Get, HttpCode, Param, Post, Query, Req } from "@nestjs/common";
import { Roles } from "../auth/auth.decorators.js";
import type { AuthRequest } from "../auth/auth.types.js";
import { assignDeveloperSchema, developerHistoryQuerySchema, developerIdSchema } from "../validators/developer.schemas.js";
import { projectIdSchema } from "../validators/project.schemas.js";
import { ProjectAssignmentsService } from "./project-assignments.service.js";

@Controller("projects/:projectId/assignments")
@Roles("ADMIN", "MANAGER")
export class ProjectAssignmentsController {
  constructor(private readonly assignments: ProjectAssignmentsService) {}

  @Get()
  list(
    @Param("projectId") projectId: string,
    @Query() query: Record<string, unknown>,
  ) {
    const parsedProjectId = projectIdSchema.safeParse(projectId);
    const history = developerHistoryQuerySchema.safeParse(query);
    if (!parsedProjectId.success || !history.success) throw new BadRequestException("Invalid assignment request.");
    return this.assignments.list(parsedProjectId.data, history.data);
  }

  @Post()
  assign(
    @Param("projectId") projectId: string,
    @Body() body: unknown,
    @Req() request: AuthRequest,
  ) {
    const parsedProjectId = projectIdSchema.safeParse(projectId);
    const parsed = assignDeveloperSchema.safeParse(body);
    if (!parsedProjectId.success || !parsed.success) throw new BadRequestException("Invalid assignment data.");
    if (!request.user) throw new BadRequestException("Authenticated actor is required.");
    return this.assignments.assign(parsedProjectId.data, parsed.data.developerId, request.user.id);
  }

  @Post(":developerId/unassign")
  @HttpCode(200)
  unassign(
    @Param("projectId") projectId: string,
    @Param("developerId") developerId: string,
    @Req() request: AuthRequest,
  ) {
    const parsedProjectId = projectIdSchema.safeParse(projectId);
    const parsedDeveloperId = developerIdSchema.safeParse(developerId);
    if (!parsedProjectId.success || !parsedDeveloperId.success) throw new BadRequestException("Invalid assignment identifiers.");
    if (!request.user) throw new BadRequestException("Authenticated actor is required.");
    return this.assignments.unassign(parsedProjectId.data, parsedDeveloperId.data, request.user.id);
  }
}
