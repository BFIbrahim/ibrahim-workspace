import { HttpException, Injectable, UnauthorizedException } from "@nestjs/common";
import { createHash } from "node:crypto";
import { PrismaService } from "../prisma/prisma.service.js";
import { DUMMY_PASSWORD_HASH, verifyPassword } from "./password.js";
import type { LoginInput } from "./auth.schemas.js";

export const publicUserSelect = { id: true, name: true, email: true, role: true } as const;

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService) {}

  async limit(key: string, maximum: number) {
    const keyHash = createHash("sha256").update(key).digest("hex");
    const rows = await this.prisma.client.$queryRaw<{ attempts: number }[]>`
      INSERT INTO "AuthThrottle" ("keyHash", "attempts", "expiresAt", "updatedAt")
      VALUES (${keyHash}, 1, now() + interval '15 minutes', now())
      ON CONFLICT ("keyHash") DO UPDATE SET
        "attempts" = CASE WHEN "AuthThrottle"."expiresAt" <= now() THEN 1 ELSE "AuthThrottle"."attempts" + 1 END,
        "expiresAt" = CASE WHEN "AuthThrottle"."expiresAt" <= now() THEN now() + interval '15 minutes' ELSE "AuthThrottle"."expiresAt" END,
        "updatedAt" = now()
      RETURNING "attempts"`;
    if (!rows[0] || rows[0].attempts > maximum) throw new HttpException("Too many attempts. Try again later.", 429);
  }

  async login(input: LoginInput) {
    await this.limit(`email:${input.email}`, 10);
    const user = await this.prisma.client.user.findUnique({ where: { email: input.email } });
    const valid = await verifyPassword(input.password, user?.passwordHash ?? DUMMY_PASSWORD_HASH);
    if (!user || !valid || !user.isActive || user.archivedAt) throw new UnauthorizedException("Invalid email or password.");
    return { id: user.id, name: user.name, email: user.email, role: user.role };
  }

  async currentUser(id: string) {
    return this.prisma.client.user.findFirst({ where: { id, isActive: true, archivedAt: null }, select: publicUserSelect });
  }
}
