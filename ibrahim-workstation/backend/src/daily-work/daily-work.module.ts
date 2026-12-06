import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module.js";
import { DailyWorkRepository } from "../repositories/daily-work.repository.js";
import { DailyWorkController } from "./daily-work.controller.js";
import { DailyWorkService } from "./daily-work.service.js";

@Module({
  imports: [PrismaModule],
  controllers: [DailyWorkController],
  providers: [DailyWorkRepository, DailyWorkService],
})
export class DailyWorkModule {}
