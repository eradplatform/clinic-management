import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

/**
 * Enforces server-resolved tenant context and validates optional `X-Tenant-Id` / `X-Branch-Id`
 * headers against the authenticated JWT tenantId and active `TenantMembership` rows.
 */
@Injectable()
export class TenantBranchGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest();
    const user = req.user;
    if (!user?.tenantId) {
      throw new ForbiddenException({
        errorCode: 'TENANT_CONTEXT_MISSING',
        message: 'Authenticated session lacks tenant context',
      });
    }

    const headerTenantId = req.headers?.['x-tenant-id'];
    if (headerTenantId && headerTenantId !== user.tenantId) {
      throw new ForbiddenException({
        errorCode: 'TENANT_ISOLATION_VIOLATION',
        message: 'Cross-tenant access denied',
      });
    }

    const headerBranchId = req.headers?.['x-branch-id'];
    if (headerBranchId && headerBranchId !== user.branchId) {
      const branch = await this.prisma.branch.findFirst({
        where: { id: String(headerBranchId), tenantId: user.tenantId, isActive: true },
        select: { id: true },
      });
      if (!branch) {
        throw new ForbiddenException({
          errorCode: 'FORBIDDEN_BRANCH_SCOPE',
          message: 'Requested branch does not exist in tenant',
        });
      }

      const membership = await this.prisma.tenantMembership.findFirst({
        where: {
          tenantId: user.tenantId,
          userId: user.userId,
          isActive: true,
          OR: [{ branchId: String(headerBranchId) }, { branchId: null }],
        },
      });
      if (!membership) {
        throw new ForbiddenException({
          errorCode: 'FORBIDDEN_BRANCH_SCOPE',
          message: 'Access to requested branch is denied',
        });
      }
      user.branchId = String(headerBranchId);
    }

    return true;
  }
}
