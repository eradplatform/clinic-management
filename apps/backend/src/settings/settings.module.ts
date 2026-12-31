import { Body, Controller, Get, Injectable, Module, Put, Query, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsArray, IsOptional, IsString, IsUUID, ValidateNested } from 'class-validator';
import { AuthenticatedUser, CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../auth/decorators/require-permissions.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { TenantBranchGuard } from '../auth/guards/tenant-branch.guard';
import { PrismaService } from '../prisma/prisma.service';

export class SettingEntryDto {
  @ApiProperty({ example: 'invoice.footer_text' })
  @IsString()
  key: string;

  @ApiProperty({ example: 'Thank you for visiting Al-Shifa Clinic' })
  @IsString()
  value: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  branchId?: string;
}

export class UpsertSettingsDto {
  @ApiProperty({ type: [SettingEntryDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SettingEntryDto)
  settings: SettingEntryDto[];
}

@Injectable()
export class SettingsService {
  constructor(private readonly prisma: PrismaService) {}

  listSettings(tenantId: string, branchId?: string) {
    return this.prisma.runInTenantContext(tenantId, null, (tx) =>
      tx.clinicSetting.findMany({
        where: { tenantId, ...(branchId ? { OR: [{ branchId }, { branchId: null }] } : {}) },
        orderBy: { key: 'asc' },
      }),
    );
  }

  async upsertSettings(tenantId: string, actorUserId: string, dto: UpsertSettingsDto) {
    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const results: any[] = [];
      for (const s of dto.settings) {
        const saved = await tx.clinicSetting.upsert({
          where: { tenantId_key: { tenantId, key: s.key } },
          update: { value: s.value, branchId: s.branchId ?? null },
          create: { tenantId, key: s.key, value: s.value, branchId: s.branchId ?? null },
        });
        results.push(saved);
      }

      await tx.auditLog.create({
        data: {
          tenantId,
          userId: actorUserId,
          action: 'SETTINGS_UPDATED',
          entityType: 'CLINIC_SETTING',
          entityId: tenantId,
          newValues: { keys: dto.settings.map((s) => s.key) },
        },
      });
      return results;
    });
  }
}

@ApiTags('Settings')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, TenantBranchGuard, PermissionsGuard)
@Controller('settings')
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get()
  @RequirePermissions('dashboard.view')
  @ApiOperation({
    summary: 'List clinic organization, invoice, prescription, and working-hour settings',
  })
  list(@CurrentUser() user: AuthenticatedUser, @Query('branchId') branchId?: string) {
    return this.settingsService.listSettings(user.tenantId, branchId);
  }

  @Put()
  @RequirePermissions('settings.manage')
  @ApiOperation({ summary: 'Upsert clinic settings' })
  upsert(@CurrentUser() user: AuthenticatedUser, @Body() dto: UpsertSettingsDto) {
    return this.settingsService.upsertSettings(user.tenantId, user.userId, dto);
  }
}

@Module({
  controllers: [SettingsController],
  providers: [SettingsService],
  exports: [SettingsService],
})
export class SettingsModule {}
