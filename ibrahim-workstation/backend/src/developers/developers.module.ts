import { Module } from "@nestjs/common";
import { DevelopersRepository } from "../repositories/developers.repository.js";
import { PrismaModule } from "../prisma/prisma.module.js";
import { DevelopersController } from "./developers.controller.js";
import { DevelopersService } from "./developers.service.js";

@Module({
  imports: [PrismaModule],
  controllers: [DevelopersController],
  providers: [DevelopersRepository, DevelopersService],
})
export class DevelopersModule {}
