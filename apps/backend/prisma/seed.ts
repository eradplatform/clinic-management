import { Prisma, PrismaClient } from '@prisma/client';
import { DEFAULT_PLANS, PERMISSION_CATALOG } from '../src/auth/rbac.constants';

const prisma = new PrismaClient();

/**
 * Idempotently seeds global SaaS SubscriptionPlans and RBAC Permission catalog.
 * Does NOT seed default production credentials or hardcoded admin passwords.
 */
async function main() {
  console.log('Seeding ERAD Clinic global catalog (plans & permissions)...');

  for (const plan of DEFAULT_PLANS) {
    await prisma.subscriptionPlan.upsert({
      where: { code: plan.code },
      update: {
        name: plan.name,
        nameAr: plan.nameAr,
        maxBranches: plan.maxBranches,
        maxUsers: plan.maxUsers,
        maxDoctors: plan.maxDoctors,
        maxPatients: plan.maxPatients,
        maxDevices: plan.maxDevices,
        featuresJson: plan.featuresJson,
        monthlyPrice: new Prisma.Decimal(plan.monthlyPrice),
        annualPrice: new Prisma.Decimal(plan.annualPrice),
      },
      create: {
        code: plan.code,
        name: plan.name,
        nameAr: plan.nameAr,
        maxBranches: plan.maxBranches,
        maxUsers: plan.maxUsers,
        maxDoctors: plan.maxDoctors,
        maxPatients: plan.maxPatients,
        maxDevices: plan.maxDevices,
        featuresJson: plan.featuresJson,
        monthlyPrice: new Prisma.Decimal(plan.monthlyPrice),
        annualPrice: new Prisma.Decimal(plan.annualPrice),
      },
    });
  }

  for (const perm of PERMISSION_CATALOG) {
    await prisma.permission.upsert({
      where: { code: perm.code },
      update: { module: perm.module, description: perm.description },
      create: perm,
    });
  }

  console.log(
    `Seeded ${DEFAULT_PLANS.length} subscription plans and ${PERMISSION_CATALOG.length} permissions.`,
  );
}

main()
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
