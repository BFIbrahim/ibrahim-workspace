import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { PrismaModule } from "../prisma/prisma.module.js";
import { AuthController } from "./auth.controller.js";
import { AuthService } from "./auth.service.js";
import { AuthenticationGuard, CsrfGuard, RolesGuard } from "./auth.guards.js";
import { AuthMaintenanceService } from "./auth-maintenance.service.js";

@Module({
  imports: [PrismaModule], controllers: [AuthController], providers: [AuthService, AuthMaintenanceService,
    { provide: APP_GUARD, useClass: CsrfGuard },
    { provide: APP_GUARD, useClass: AuthenticationGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
  exports: [AuthService],
})
export class AuthModule {}
