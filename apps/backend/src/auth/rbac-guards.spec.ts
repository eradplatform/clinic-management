import { ExecutionContext, ForbiddenException, HttpException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { PERMISSIONS_KEY } from './decorators/require-permissions.decorator';
import { EradEntitlementGuard } from './guards/erad-entitlement.guard';
import { PermissionsGuard } from './guards/permissions.guard';
import { TenantBranchGuard } from './guards/tenant-branch.guard';

describe('RBAC, TenantBranch & ERAD Entitlement Guards', () => {
  it('PermissionsGuard enforces granular clinic permissions and allows wildcard', () => {
    const guard = new PermissionsGuard(new Reflector());

    const makeCtx = (userPerms: string[], required: string[]) =>
      ({
        getHandler: () => {
          const fn = () => {};
          Reflect.defineMetadata(PERMISSIONS_KEY, required, fn);
          return fn;
        },
        getClass: () => class Dummy {},
        switchToHttp: () => ({
          getRequest: () => ({ user: { permissions: userPerms } }),
        }),
      }) as unknown as ExecutionContext;

    expect(guard.canActivate(makeCtx(['*'], ['medical_records.amend']))).toBe(true);
    expect(
      guard.canActivate(makeCtx(['patients.view', 'patients.create'], ['patients.create'])),
    ).toBe(true);
    expect(() => guard.canActivate(makeCtx(['patients.view'], ['medical_records.create']))).toThrow(
      ForbiddenException,
    );
  });

  it('TenantBranchGuard rejects manipulated X-Tenant-Id headers', async () => {
    const prismaMock: any = {
      branch: { findFirst: jest.fn() },
      tenantMembership: { findFirst: jest.fn() },
    };
    const guard = new TenantBranchGuard(prismaMock);

    const ctx = {
      switchToHttp: () => ({
        getRequest: () => ({
          user: { userId: 'u1', tenantId: 'tenant-1', branchId: 'b1' },
          headers: { 'x-tenant-id': 'tenant-2' },
        }),
      }),
    } as unknown as ExecutionContext;

    await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
  });

  it('EradEntitlementGuard enforces read-only on expired subscription and denies unentitled features', async () => {
    const prismaMock: any = {
      tenant: {
        findUnique: jest.fn().mockResolvedValue({
          eradCustomerId: 'cust-1',
          eradStatus: 'expired',
          eradReadOnly: true,
          eradExpiresAt: new Date(Date.now() - 1000),
          eradEntitlements: { emr: true, laboratory: false },
          eradSyncedAt: new Date(),
        }),
      },
    };
    const guard = new EradEntitlementGuard(
      new Reflector(),
      prismaMock,
      new JwtService({ secret: 'test_secret' }),
    );

    const makeHttpCtx = (method: string, url: string) =>
      ({
        getHandler: () => () => {},
        getClass: () => class Dummy {},
        switchToHttp: () => ({
          getRequest: () => ({
            method,
            originalUrl: url,
            user: { tenantId: 't1' },
            headers: {},
          }),
        }),
      }) as unknown as ExecutionContext;

    await expect(guard.canActivate(makeHttpCtx('POST', '/api/v1/patients'))).rejects.toThrow(
      HttpException,
    );
    await expect(
      guard.canActivate(makeHttpCtx('GET', '/api/v1/laboratory/requests')),
    ).rejects.toThrow(ForbiddenException);
    await expect(guard.canActivate(makeHttpCtx('GET', '/api/v1/patients'))).resolves.toBe(true);
  });
});
