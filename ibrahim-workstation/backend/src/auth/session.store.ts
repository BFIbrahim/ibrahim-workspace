import session from "express-session";
import { createHash } from "node:crypto";
import type { PrismaService } from "../prisma/prisma.service.js";
import type { Prisma } from "../generated/prisma/client.js";
import "./auth.types.js";

type Callback = (error?: Error | null) => void;
const digest = (sid: string) => createHash("sha256").update(sid).digest("hex");

export class PrismaSessionStore extends session.Store {
  constructor(private readonly prisma: PrismaService) { super(); }

  get(sid: string, callback: (error: Error | null, data?: session.SessionData | null) => void) {
    this.prisma.client.authSession.findUnique({ where: { tokenHash: digest(sid) } }).then(async (row) => {
      if (!row) return callback(null, null);
      if (row.expiresAt <= new Date()) {
        await this.prisma.client.authSession.deleteMany({ where: { tokenHash: digest(sid) } });
        return callback(null, null);
      }
      callback(null, row.data as unknown as session.SessionData);
    }).catch(() => callback(new Error("Session storage is unavailable.")));
  }

  set(sid: string, data: session.SessionData, callback: Callback = () => {}) {
    const record = {
      userId: data.userId ?? null,
      data: JSON.parse(JSON.stringify(data)) as Prisma.InputJsonValue,
      expiresAt: new Date(data.cookie.expires ?? Date.now() + 8 * 60 * 60 * 1000),
    };
    this.prisma.client.authSession.upsert({ where: { tokenHash: digest(sid) }, create: { tokenHash: digest(sid), ...record }, update: record })
      .then(() => callback()).catch(() => callback(new Error("Session storage is unavailable.")));
  }

  destroy(sid: string, callback: Callback = () => {}) {
    this.prisma.client.authSession.deleteMany({ where: { tokenHash: digest(sid) } })
      .then(() => callback()).catch(() => callback(new Error("Session storage is unavailable.")));
  }

  touch(sid: string, data: session.SessionData, callback: Callback = () => {}) {
    this.prisma.client.authSession.updateMany({ where: { tokenHash: digest(sid) }, data: { expiresAt: new Date(data.cookie.expires ?? Date.now() + 8 * 60 * 60 * 1000) } })
      .then(() => callback()).catch(() => callback(new Error("Session storage is unavailable.")));
  }
}
