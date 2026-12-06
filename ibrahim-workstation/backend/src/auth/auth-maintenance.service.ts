import { Injectable, Logger } from "@nestjs/common";
import type { OnModuleInit, OnApplicationShutdown } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service.js";

@Injectable()
export class AuthMaintenanceService implements OnModuleInit, OnApplicationShutdown {
  private timer?: NodeJS.Timeout;
  constructor(private readonly prisma: PrismaService) {}
  onModuleInit() {
    this.timer = setInterval(() => { void this.cleanup(); }, 15 * 60 * 1000);
    this.timer.unref();
  }
  private async cleanup() {
    try {
      const now = new Date();
      await Promise.all([
        this.prisma.client.authSession.deleteMany({ where: { expiresAt: { lt: now } } }),
        this.prisma.client.authThrottle.deleteMany({ where: { expiresAt: { lt: now } } }),
      ]);
    } catch { Logger.error("Authentication expiry cleanup failed.", "AuthMaintenance"); }
  }
  onApplicationShutdown() { if (this.timer) clearInterval(this.timer); }
}
