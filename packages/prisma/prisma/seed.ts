import 'dotenv/config';

import { PrismaClient, UserRole } from '../src/generated/client';
import * as argon2 from 'argon2';

const prisma = new PrismaClient();

/**
 * Seeds a local super-admin for Phase 2 authentication testing.
 * Password comes from SEED_SUPERADMIN_PASSWORD (never commit real secrets).
 */
async function main(): Promise<void> {
  const email = (process.env.SEED_SUPERADMIN_EMAIL ?? 'admin@example.com').toLowerCase();
  const password = process.env.SEED_SUPERADMIN_PASSWORD ?? 'ChangeMeNow!123';
  const fullName = process.env.SEED_SUPERADMIN_NAME ?? 'Platform Admin';

  const passwordHash = await argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 1,
  });

  await prisma.user.upsert({
    where: { email },
    update: {
      passwordHash,
      fullName,
      role: UserRole.SUPER_ADMIN,
      isActive: true,
    },
    create: {
      email,
      passwordHash,
      fullName,
      role: UserRole.SUPER_ADMIN,
      isActive: true,
    },
  });

  // Avoid printing passwords.
  console.log(`Seeded super admin: ${email}`);
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
