import type { PrismaClient } from "../generated/prisma/client.js";
import { adminSchema } from "./auth.schemas.js";
import { hashPassword } from "./password.js";
import { publicUserSelect } from "./auth.service.js";

export async function bootstrapFirstAdmin(prisma: PrismaClient, input: unknown) {
  const result = adminSchema.safeParse(input);
  if (!result.success) throw new Error("Provide a name, valid email and a 15–128 character password locally.");
  const passwordHash = await hashPassword(result.data.password);
  return prisma.$transaction(async (transaction) => {
    // Serialize concurrent bootstrap commands, then recheck inside the lock.
    await transaction.$executeRaw`SELECT pg_advisory_xact_lock(706120026)`;
    if (await transaction.user.count() !== 0) throw new Error("Bootstrap is closed because an account already exists.");
    return transaction.user.create({ data: {
      name: result.data.name, email: result.data.email, passwordHash, role: "ADMIN",
    }, select: publicUserSelect });
  });
}
