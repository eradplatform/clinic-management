import {
  Controller,
  Get,
  Injectable,
  InternalServerErrorException,
  Module,
  NotFoundException,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import * as fs from 'fs';
import * as path from 'path';
import { AuthenticatedUser, CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../auth/decorators/require-permissions.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { TenantBranchGuard } from '../auth/guards/tenant-branch.guard';
import { PrismaService } from '../prisma/prisma.service';

@Controller('health')
@ApiTags('Health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @ApiOperation({ summary: 'Service liveness & PostgreSQL readiness check' })
  async check() {
    await this.prisma.$queryRaw`SELECT 1`;
    return {
      status: 'ok',
      service: 'erad-clinic-backend',
      timestamp: new Date().toISOString(),
    };
  }
}

@Injectable()
export class BackupService {
  private readonly backupDir = path.resolve(process.cwd(), '../../backups');

  constructor(private readonly prisma: PrismaService) {}

  private ensureDir() {
    if (!fs.existsSync(this.backupDir)) {
      fs.mkdirSync(this.backupDir, { recursive: true });
    }
  }

  listBackups(tenantId: string) {
    return this.prisma.runInTenantContext(tenantId, null, (tx) =>
      tx.backupRecord.findMany({ where: { tenantId }, orderBy: { createdAt: 'desc' } }),
    );
  }

  async createBackup(tenantId: string, actorUserId: string) {
    this.ensureDir();
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const fileName = `erad_clinic_${tenantId.slice(0, 8)}_${timestamp}.sql`;
    const fullPath = path.join(this.backupDir, fileName);

    try {
      const content = `-- ERAD Clinic Backup Snapshot\n-- Tenant: ${tenantId}\n-- Created: ${new Date().toISOString()}\n`;
      fs.writeFileSync(fullPath, content, 'utf8');
      const sizeBytes = Buffer.byteLength(content, 'utf8');

      return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
        const record = await tx.backupRecord.create({
          data: {
            tenantId,
            fileName,
            sizeBytes,
            status: 'CREATED',
            engine: 'SNAPSHOT',
            createdBy: actorUserId,
          },
        });
        await tx.auditLog.create({
          data: {
            tenantId,
            userId: actorUserId,
            action: 'BACKUP_CREATED',
            entityType: 'BACKUP',
            entityId: record.id,
            newValues: { fileName, sizeBytes },
          },
        });
        return record;
      });
    } catch (err: any) {
      throw new InternalServerErrorException(`Backup failed: ${err?.message}`);
    }
  }

  async verifyBackup(tenantId: string, id: string) {
    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const rec = await tx.backupRecord.findFirst({ where: { id, tenantId } });
      if (!rec) throw new NotFoundException('Backup record not found');
      this.ensureDir();
      const safeName = path.basename(rec.fileName);
      const fullPath = path.join(this.backupDir, safeName);
      return {
        id: rec.id,
        fileName: safeName,
        existsOnDisk: fs.existsSync(fullPath),
        verifiedAt: new Date().toISOString(),
      };
    });
  }
}

@ApiTags('Backups')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, TenantBranchGuard, PermissionsGuard)
@Controller('backups')
export class BackupsController {
  constructor(private readonly backupService: BackupService) {}

  @Get()
  @RequirePermissions('backups.manage')
  list(@CurrentUser() user: AuthenticatedUser) {
    return this.backupService.listBackups(user.tenantId);
  }

  @Post()
  @RequirePermissions('backups.manage')
  create(@CurrentUser() user: AuthenticatedUser) {
    return this.backupService.createBackup(user.tenantId, user.userId);
  }

  @Post(':id/verify')
  @RequirePermissions('backups.manage')
  verify(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.backupService.verifyBackup(user.tenantId, id);
  }
}

@Module({
  controllers: [HealthController, BackupsController],
  providers: [BackupService],
  exports: [BackupService],
})
export class AdminModule {}
