import { Injectable, Logger, ServiceUnavailableException } from "@nestjs/common";
import type { OnModuleInit, OnApplicationShutdown } from "@nestjs/common";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client.js";
import { getDatabaseEnvironment } from "../lib/env.js";

@Injectable()
export class PrismaService implements OnModuleInit, OnApplicationShutdown {
  private database: PrismaClient | undefined;
  private readonly logger = new Logger(PrismaService.name);

  get client(): PrismaClient {
    if (!this.database) throw new ServiceUnavailableException("Database is unavailable.");
    return this.database;
  }

  async onModuleInit() {
    if (!process.env.DATABASE_URL) {
      if (process.env.NODE_ENV === "production") throw new Error("Database configuration is required in production.");
      this.logger.warn("Database is not configured. API liveness remains available; database readiness returns 503.");
      return;
    }
    const { DATABASE_URL } = getDatabaseEnvironment();
    const adapter = new PrismaPg({
      connectionString: DATABASE_URL,
      max: 5,
      connectionTimeoutMillis: 5000,
      idleTimeoutMillis: 10000,
      statement_timeout: 5000,
    }, {
      // Driver errors may contain connection details; log only safe summaries.
      onPoolError: () => this.logger.error("Database pool connection failed."),
      onConnectionError: () => this.logger.error("Database connection failed."),
    });
    const client = new PrismaClient({ adapter, errorFormat: "minimal", log: [] });
    try {
      await client.$connect();
      await client.$queryRaw`SELECT 1`;
      this.database = client;
      this.logger.log("Database connection verified.");
    } catch {
      await client.$disconnect().catch(() => this.logger.error("Database cleanup failed after connection failure."));
      throw new Error("Database connection failed. Check the secure backend configuration and network access.");
    }
  }

  async verifyConnection() {
    try {
      await this.client.$queryRaw`SELECT 1`;
    } catch {
      throw new ServiceUnavailableException("Database is unavailable.");
    }
    return { status: "ok", scope: "database" } as const;
  }

  async onApplicationShutdown() {
    if (this.database) {
      await this.database.$disconnect();
      this.database = undefined;
    }
  }
}
