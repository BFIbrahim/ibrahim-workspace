import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module.js";
import type { ServerEnvironment } from "./lib/env.js";
import type { NestExpressApplication } from "@nestjs/platform-express";
import session from "express-session";
import { PrismaService } from "./prisma/prisma.service.js";
import { PrismaSessionStore } from "./auth/session.store.js";
import { SESSION_COOKIE } from "./auth/auth.controller.js";
import { SafeExceptionFilter } from "./lib/safe-exception.filter.js";
import type { Request, Response, NextFunction } from "express";

export async function createApp(environment: ServerEnvironment) {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  configureApp(app, environment);
  return app;
}

export function configureApp(app: NestExpressApplication, environment: ServerEnvironment) {
  app.useBodyParser("json", { limit: "8kb" });
  app.getHttpAdapter().getInstance().disable("x-powered-by");
  app.getHttpAdapter().getInstance().set("trust proxy", environment.TRUST_PROXY_HOPS);
  app.getHttpAdapter().getInstance().locals.frontendOrigin = environment.FRONTEND_ORIGIN;
  app.use("/api/auth", (_request: Request, response: Response, next: NextFunction) => {
    response.setHeader("Cache-Control", "no-store");
    next();
  });
  app.use(session({
    name: SESSION_COOKIE,
    secret: environment.SESSION_SECRET,
    store: new PrismaSessionStore(app.get(PrismaService)),
    resave: false, saveUninitialized: false, rolling: true,
    cookie: { httpOnly: true, secure: environment.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 8 * 60 * 60 * 1000 },
  }));
  app.useGlobalFilters(new SafeExceptionFilter());
  app.setGlobalPrefix("api");
  app.enableCors({
    origin: environment.FRONTEND_ORIGIN,
    methods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    credentials: true,
  });
  app.enableShutdownHooks();
}
