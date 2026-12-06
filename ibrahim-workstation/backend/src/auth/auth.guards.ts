import { ForbiddenException, Injectable, UnauthorizedException } from "@nestjs/common";
import type { CanActivate, ExecutionContext } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { timingSafeEqual } from "node:crypto";
import { AuthService } from "./auth.service.js";
import { PUBLIC_ROUTE, REQUIRED_ROLES } from "./auth.decorators.js";
import type { AuthRequest } from "./auth.types.js";
import type { UserRole } from "../generated/prisma/enums.js";

@Injectable()
export class AuthenticationGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly auth: AuthService) {}

  async canActivate(context: ExecutionContext) {
    if (this.reflector.getAllAndOverride<boolean>(PUBLIC_ROUTE, [context.getHandler(), context.getClass()])) return true;
    const request = context.switchToHttp().getRequest<AuthRequest>();
    if (!request.session?.userId) throw new UnauthorizedException("Authentication required.");
    if (!request.session.authenticatedAt || Date.now() - request.session.authenticatedAt > 24 * 60 * 60 * 1000) {
      await new Promise<void>((resolve, reject) => request.session.destroy(error => error ? reject(error) : resolve()));
      throw new UnauthorizedException("Authentication required.");
    }
    const user = await this.auth.currentUser(request.session.userId);
    if (!user) {
      await new Promise<void>((resolve, reject) => request.session.destroy(error => error ? reject(error) : resolve()));
      throw new UnauthorizedException("Authentication required.");
    }
    request.user = user;
    return true;
  }
}

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}
  canActivate(context: ExecutionContext) {
    const roles = this.reflector.getAllAndOverride<UserRole[]>(REQUIRED_ROLES, [context.getHandler(), context.getClass()]);
    if (!roles?.length) return true;
    const request = context.switchToHttp().getRequest<AuthRequest>();
    if (!request.user || !roles.includes(request.user.role)) throw new ForbiddenException("Access denied.");
    return true;
  }
}

@Injectable()
export class CsrfGuard implements CanActivate {
  canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<AuthRequest>();
    if (["GET", "HEAD", "OPTIONS"].includes(request.method)) return true;
    const expectedOrigin = request.app.locals.frontendOrigin as string;
    const received = request.get("x-csrf-token");
    const expected = request.session?.csrfToken;
    if (request.get("origin") !== expectedOrigin || !received || !expected || !/^[a-f0-9]{64}$/.test(received) || received.length !== expected.length ||
        !timingSafeEqual(Buffer.from(received), Buffer.from(expected))) throw new ForbiddenException("Request verification failed.");
    return true;
  }
}
