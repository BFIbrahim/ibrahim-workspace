import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module.js";
import { ProjectsRepository } from "../repositories/projects.repository.js";
import { ProjectAssignmentsController } from "./project-assignments.controller.js";
import { ProjectAssignmentsService } from "./project-assignments.service.js";
import { ProjectsController } from "./projects.controller.js";
import { ProjectsService } from "./projects.service.js";

@Module({
  imports: [PrismaModule],
  controllers: [ProjectsController, ProjectAssignmentsController],
  providers: [ProjectsRepository, ProjectsService, ProjectAssignmentsService],
})
export class ProjectsModule {}
