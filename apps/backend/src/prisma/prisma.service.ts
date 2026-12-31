import { Global, Injectable, Module, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';

/**
 * NestJS wrapper around PrismaClient managing PostgreSQL connection lifecycle
 * and transaction-scoped multi-tenant PostgreSQL RLS context execution.
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }

  /**
   * Executes a callback inside a PostgreSQL transaction bound to `erad_clinic_app`
   * with `app.current_tenant_id` (and optional `app.current_branch_id`) enforced via RLS.
   */
  async runInTenantContext<T>(
    tenantId: string,
    branchId: string | null,
    fn: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    if (!tenantId) {
      throw new Error('tenantId is required for runInTenantContext');
    }
    return this.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(`SET LOCAL ROLE erad_clinic_app`);
      await tx.$executeRaw`SELECT set_config('app.current_tenant_id', ${tenantId}, true)`;
      await tx.$executeRaw`SELECT set_config('app.current_branch_id', ${branchId ?? ''}, true)`;
      return fn(tx);
    });
  }
}

@Global()
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}
