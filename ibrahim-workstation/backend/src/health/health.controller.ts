import { Controller, Get } from "@nestjs/common";
import { HealthService } from "./health.service.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { Public } from "../auth/auth.decorators.js";

@Controller("health")
@Public()
export class HealthController {
  constructor(
    private readonly healthService: HealthService,
    private readonly prisma: PrismaService,
  ) {}

  @Get()
  getHealth() {
    return this.healthService.getHealth();
  }

  @Get("ready")
  getReadiness() {
    return this.prisma.verifyConnection();
  }
}
