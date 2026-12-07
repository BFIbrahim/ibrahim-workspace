import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module.js";
import { SettingsModule } from "../settings/settings.module.js";
import { DailyWorkRepository } from "../repositories/daily-work.repository.js";
import { DailyWorkController } from "./daily-work.controller.js";
import { DailyWorkService } from "./daily-work.service.js";

@Module({
  imports: [PrismaModule, SettingsModule],
  controllers: [DailyWorkController],
  providers: [DailyWorkRepository, DailyWorkService],
})
export class DailyWorkModule {}
