import { Body, Controller, Get, Module, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser, CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../auth/decorators/require-permissions.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { TenantBranchGuard } from '../auth/guards/tenant-branch.guard';
import {
  DefaultExternalMessagingProvider,
  NotificationsService,
  UpdateNotificationPreferencesDto,
} from './notifications.service';

@ApiTags('Notifications')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, TenantBranchGuard, PermissionsGuard)
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  @RequirePermissions('notifications.view')
  list(@CurrentUser() user: AuthenticatedUser) {
    return this.notificationsService.listNotifications(user.tenantId, user.userId);
  }

  @Patch(':id/read')
  @RequirePermissions('notifications.view')
  markRead(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.notificationsService.markRead(user.tenantId, user.userId, id);
  }

  @Post('mark-all-read')
  @RequirePermissions('notifications.view')
  markAllRead(@CurrentUser() user: AuthenticatedUser) {
    return this.notificationsService.markAllRead(user.tenantId, user.userId);
  }

  @Get('preferences')
  @RequirePermissions('notifications.view')
  getPreferences(@CurrentUser() user: AuthenticatedUser) {
    return this.notificationsService.getPreferences(user.tenantId, user.userId);
  }

  @Patch('preferences')
  @RequirePermissions('notifications.manage')
  updatePreferences(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateNotificationPreferencesDto,
  ) {
    return this.notificationsService.updatePreferences(user.tenantId, user.userId, dto);
  }

  @Post('appointments/:id/remind')
  @RequirePermissions('appointments.update')
  @ApiOperation({
    summary: 'Create in-app reminder and attempt configured external messaging channel',
  })
  sendReminder(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.notificationsService.sendAppointmentReminder(user.tenantId, user.userId, id);
  }
}

@Module({
  controllers: [NotificationsController],
  providers: [NotificationsService, DefaultExternalMessagingProvider],
  exports: [NotificationsService],
})
export class NotificationsModule {}
