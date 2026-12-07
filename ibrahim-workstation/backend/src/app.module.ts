import { Module } from "@nestjs/common";
import { HealthModule } from "./health/health.module.js";
import { AuthModule } from "./auth/auth.module.js";
import { DashboardModule } from "./dashboard/dashboard.module.js";
import { ProjectsModule } from "./projects/projects.module.js";
import { DevelopersModule } from "./developers/developers.module.js";
import { DailyWorkModule } from "./daily-work/daily-work.module.js";
import { PerformanceModule } from "./performance/performance.module.js";
import { ReportsModule } from "./reports/reports.module.js";
import { DiscordUpdatesModule } from "./discord-updates/discord-updates.module.js";
import { SettingsModule } from "./settings/settings.module.js";

@Module({ imports: [AuthModule, DashboardModule, HealthModule, ProjectsModule, DevelopersModule, DailyWorkModule, PerformanceModule, ReportsModule, DiscordUpdatesModule, SettingsModule] })
export class AppModule {}
