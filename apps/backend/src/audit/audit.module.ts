import { Controller, Get, Injectable, Module, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser, CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../auth/decorators/require-permissions.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { TenantBranchGuard } from '../auth/guards/tenant-branch.guard';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  listAuditLogs(
    tenantId: string,
    query: { entityType?: string; action?: string; userId?: string; limit?: number },
  ) {
    const take = Math.min(Math.max(Number(query.limit ?? 100), 1), 500);
    return this.prisma.runInTenantContext(tenantId, null, (tx) =>
      tx.auditLog.findMany({
        where: {
          tenantId,
          ...(query.entityType ? { entityType: query.entityType } : {}),
          ...(query.action ? { action: query.action } : {}),
          ...(query.userId ? { userId: query.userId } : {}),
        },
        include: {
          user: { select: { id: true, username: true, fullName: true, fullNameAr: true } },
        },
        orderBy: { createdAt: 'desc' },
        take,
      }),
    );
  }
}

@ApiTags('Audit Logs')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, TenantBranchGuard, PermissionsGuard)
@Controller('audit-logs')
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get()
  @RequirePermissions('audit.view')
  @ApiOperation({ summary: 'List immutable tenant audit trail' })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query('entityType') entityType?: string,
    @Query('action') action?: string,
    @Query('userId') userId?: string,
    @Query('limit') limit?: string,
  ) {
    return this.auditService.listAuditLogs(user.tenantId, {
      entityType,
      action,
      userId,
      limit: limit ? Number(limit) : 100,
    });
  }
}

@Module({
  controllers: [AuditController],
  providers: [AuditService],
  exports: [AuditService],
})
export class AuditModule {}
