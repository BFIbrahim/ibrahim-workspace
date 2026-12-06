import { BadRequestException, Body, Controller, Get, HttpCode, Post, Req, Res } from "@nestjs/common";
import { randomBytes } from "node:crypto";
import type { Response } from "express";
import { AuthService } from "./auth.service.js";
import { Public } from "./auth.decorators.js";
import { loginSchema } from "./auth.schemas.js";
import type { AuthRequest } from "./auth.types.js";

export const SESSION_COOKIE = "iw.sid";

@Controller("auth")
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Get("csrf")
  async csrf(@Req() request: AuthRequest, @Res({ passthrough: true }) response: Response) {
    response.setHeader("Cache-Control", "no-store");
    await this.auth.limit(`csrf-ip:${request.ip ?? request.socket.remoteAddress ?? "unknown"}`, 60);
    request.session.csrfToken ??= randomBytes(32).toString("hex");
    return { csrfToken: request.session.csrfToken };
  }

  @Public()
  @Post("login")
  @HttpCode(200)
  async login(@Body() body: unknown, @Req() request: AuthRequest, @Res({ passthrough: true }) response: Response) {
    response.setHeader("Cache-Control", "no-store");
    await this.auth.limit(`ip:${request.ip ?? request.socket.remoteAddress ?? "unknown"}`, 30);
    const result = loginSchema.safeParse(body);
    if (!result.success) throw new BadRequestException("Invalid request data.");
    const user = await this.auth.login(result.data);
    await new Promise<void>((resolve, reject) => request.session.regenerate(error => error ? reject(error) : resolve()));
    request.session.userId = user.id;
    request.session.authenticatedAt = Date.now();
    request.session.csrfToken = randomBytes(32).toString("hex");
    await new Promise<void>((resolve, reject) => request.session.save(error => error ? reject(error) : resolve()));
    return { user, csrfToken: request.session.csrfToken };
  }

  @Get("me")
  me(@Req() request: AuthRequest, @Res({ passthrough: true }) response: Response) {
    response.setHeader("Cache-Control", "no-store");
    return { user: request.user };
  }

  @Public()
  @Post("logout")
  @HttpCode(204)
  async logout(@Req() request: AuthRequest, @Res({ passthrough: true }) response: Response) {
    const secure = request.session.cookie.secure === true;
    await new Promise<void>((resolve, reject) => request.session.destroy(error => error ? reject(error) : resolve()));
    response.clearCookie(SESSION_COOKIE, { httpOnly: true, sameSite: "lax", path: "/", secure });
  }
}
