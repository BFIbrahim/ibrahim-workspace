import type { PrismaClient } from "../generated/prisma/client.js";
import { adminPasswordResetSchema } from "./auth.schemas.js";
import { hashPassword } from "./password.js";

export async function resetAdminPassword(prisma: PrismaClient, input: unknown) {
  const result = adminPasswordResetSchema.safeParse(input);
  if (!result.success) throw new Error("Provide a valid administrator email and a 15–128 character password locally.");
  const passwordHash = await hashPassword(result.data.password);

  return prisma.$transaction(async transaction => {
    await transaction.$executeRaw`SELECT pg_advisory_xact_lock(706120027)`;
    const admin = await transaction.user.findUnique({
      where: { email: result.data.email },
      select: { id: true, role: true, isActive: true, archivedAt: true },
    });
    if (!admin || admin.role !== "ADMIN" || !admin.isActive || admin.archivedAt) {
      throw new Error("An active administrator with that email was not found.");
    }

    const updated = await transaction.user.updateMany({
      where: { id: admin.id, role: "ADMIN", isActive: true, archivedAt: null },
      data: { passwordHash },
    });
    if (updated.count !== 1) throw new Error("Administrator password was not updated.");

    const revoked = await transaction.authSession.deleteMany({ where: { userId: admin.id } });
    return { sessionsRevoked: revoked.count };
  });
}
