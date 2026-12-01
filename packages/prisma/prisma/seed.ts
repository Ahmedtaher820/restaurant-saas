import 'dotenv/config';

import { BillingPeriod, PrismaClient, UserRole } from '../src/generated/client';
import * as argon2 from 'argon2';

const prisma = new PrismaClient();

const FEATURES = [
  {
    code: 'QR_ORDERING',
    description: 'Public QR validate + customer ordering',
    defaultEnabled: true,
  },
  {
    code: 'OFFERS',
    description: 'Discount and combo offers',
    defaultEnabled: false,
  },
  {
    code: 'MENU_IMPORT',
    description: 'AI menu importer',
    defaultEnabled: false,
  },
  {
    code: 'REALTIME_ORDERS',
    description: 'Live order board WebSocket fan-out',
    defaultEnabled: true,
  },
] as const;

/**
 * Seeds platform bootstrap data: super-admin, features, and subscription plans.
 * Passwords come from env (never commit real secrets).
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

  for (const feature of FEATURES) {
    await prisma.featureDefinition.upsert({
      where: { code: feature.code },
      update: {
        description: feature.description,
        defaultEnabled: feature.defaultEnabled,
      },
      create: feature,
    });
  }

  const featureRows = await prisma.featureDefinition.findMany();
  const byCode = new Map(featureRows.map((row) => [row.code, row.id]));

  const plans = [
    {
      code: 'STARTER',
      nameI18n: { ar: 'أساسي', en: 'Starter' },
      priceMinor: 0,
      features: ['QR_ORDERING', 'OFFERS', 'REALTIME_ORDERS'],
      limits: { maxTables: 20, maxProducts: 200 },
    },
    {
      code: 'GROWTH',
      nameI18n: { ar: 'نمو', en: 'Growth' },
      priceMinor: 29_900,
      features: ['QR_ORDERING', 'OFFERS', 'MENU_IMPORT', 'REALTIME_ORDERS'],
      limits: { maxTables: 100, maxProducts: 2000 },
    },
    {
      code: 'ENTERPRISE',
      nameI18n: { ar: 'مؤسسات', en: 'Enterprise' },
      priceMinor: 99_900,
      features: ['QR_ORDERING', 'OFFERS', 'MENU_IMPORT', 'REALTIME_ORDERS'],
      limits: { maxTables: 1000, maxProducts: 20_000 },
    },
  ] as const;

  for (const plan of plans) {
    const upserted = await prisma.subscriptionPlan.upsert({
      where: { code: plan.code },
      update: {
        nameI18n: plan.nameI18n,
        priceMinor: plan.priceMinor,
        currency: 'AED',
        billingPeriod: BillingPeriod.MONTHLY,
        isActive: true,
        limits: plan.limits,
      },
      create: {
        code: plan.code,
        nameI18n: plan.nameI18n,
        priceMinor: plan.priceMinor,
        currency: 'AED',
        billingPeriod: BillingPeriod.MONTHLY,
        isActive: true,
        limits: plan.limits,
      },
    });

    await prisma.planFeature.deleteMany({ where: { planId: upserted.id } });
    await prisma.planFeature.createMany({
      data: plan.features
        .map((code) => byCode.get(code))
        .filter((id): id is string => Boolean(id))
        .map((featureId) => ({
          planId: upserted.id,
          featureId,
          enabled: true,
        })),
    });
  }

  // Avoid printing passwords.
  console.log(`Seeded super admin: ${email}`);
  console.log(`Seeded features: ${FEATURES.map((f) => f.code).join(', ')}`);
  console.log(`Seeded plans: ${plans.map((p) => p.code).join(', ')}`);
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
