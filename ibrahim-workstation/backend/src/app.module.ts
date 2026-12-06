import { Module } from "@nestjs/common";
import { HealthModule } from "./health/health.module.js";
import { AuthModule } from "./auth/auth.module.js";
import { DashboardModule } from "./dashboard/dashboard.module.js";
import { ProjectsModule } from "./projects/projects.module.js";

@Module({ imports: [AuthModule, DashboardModule, HealthModule, ProjectsModule] })
export class AppModule {}
