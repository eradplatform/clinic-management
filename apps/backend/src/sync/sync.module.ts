import { Body, Controller, Get, Module, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AppointmentsModule } from '../appointments/appointments.module';
import { AuthenticatedUser, CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../auth/decorators/require-permissions.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { TenantBranchGuard } from '../auth/guards/tenant-branch.guard';
import { BillingModule } from '../billing/billing.module';
import { InventoryModule } from '../inventory/inventory.module';
import { PatientsModule } from '../patients/patients.module';
import { RegisterDeviceDto, ResolveConflictDto, SyncPushDto, SyncService } from './sync.service';

@ApiTags('Offline Synchronization')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, TenantBranchGuard, PermissionsGuard)
@Controller('sync')
export class SyncController {
  constructor(private readonly syncService: SyncService) {}

  @Get('devices')
  @RequirePermissions('sync.access')
  listDevices(@CurrentUser() user: AuthenticatedUser) {
    return this.syncService.listDevices(user.tenantId);
  }

  @Post('devices/register')
  @RequirePermissions('sync.access')
  registerDevice(@CurrentUser() user: AuthenticatedUser, @Body() dto: RegisterDeviceDto) {
    return this.syncService.registerDevice(user.tenantId, dto);
  }

  @Post('push')
  @RequirePermissions('sync.access')
  @ApiOperation({ summary: 'Idempotently replay offline outbox batch with conflict detection' })
  push(@CurrentUser() user: AuthenticatedUser, @Body() dto: SyncPushDto) {
    return this.syncService.push(user.tenantId, user.userId, user.branchId, user.permissions, dto);
  }

  @Get('pull')
  @RequirePermissions('sync.access')
  @ApiOperation({ summary: 'Pull incremental deltas and tombstones since cursor' })
  pull(@CurrentUser() user: AuthenticatedUser, @Query('cursor') cursor?: string) {
    return this.syncService.pull(user.tenantId, cursor);
  }

  @Get('conflicts')
  @RequirePermissions('sync.manage')
  listConflicts(@CurrentUser() user: AuthenticatedUser) {
    return this.syncService.listConflicts(user.tenantId);
  }

  @Post('conflicts/:id/resolve')
  @RequirePermissions('sync.manage')
  resolveConflict(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: ResolveConflictDto,
  ) {
    return this.syncService.resolveConflict(user.tenantId, user.userId, id, dto);
  }
}

@Module({
  imports: [PatientsModule, AppointmentsModule, BillingModule, InventoryModule],
  controllers: [SyncController],
  providers: [SyncService],
  exports: [SyncService],
})
export class SyncModule {}
