import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module.js";
import { SettingsModule } from "../settings/settings.module.js";
import { PerformanceRepository } from "../repositories/performance.repository.js";
import { PerformanceController } from "./performance.controller.js";
import { PerformanceService } from "./performance.service.js";

@Module({
  imports: [PrismaModule, SettingsModule],
  controllers: [PerformanceController],
  providers: [PerformanceRepository, PerformanceService],
})
export class PerformanceModule {}
