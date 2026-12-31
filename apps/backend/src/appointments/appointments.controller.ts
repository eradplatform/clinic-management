import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AppointmentStatus } from '@prisma/client';
import { AuthenticatedUser, CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../auth/decorators/require-permissions.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { TenantBranchGuard } from '../auth/guards/tenant-branch.guard';
import { AppointmentsService } from './appointments.service';
import {
  CancelAppointmentDto,
  CreateAppointmentDto,
  ListAppointmentsQueryDto,
  RescheduleAppointmentDto,
  UpdateAppointmentDto,
} from './dto/appointments.dto';

@ApiTags('Appointments')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, TenantBranchGuard, PermissionsGuard)
@Controller('appointments')
export class AppointmentsController {
  constructor(private readonly appointmentsService: AppointmentsService) {}

  @Get()
  @RequirePermissions('appointments.view')
  @ApiOperation({ summary: 'List appointments with branch/doctor/patient/date/status filters' })
  list(@CurrentUser() user: AuthenticatedUser, @Query() query: ListAppointmentsQueryDto) {
    return this.appointmentsService.listAppointments(user.tenantId, query);
  }

  @Get(':id')
  @RequirePermissions('appointments.view')
  @ApiOperation({ summary: 'Get appointment details and status history' })
  getOne(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.appointmentsService.getAppointment(user.tenantId, id);
  }

  @Post()
  @RequirePermissions('appointments.create')
  @ApiOperation({ summary: 'Book new appointment with conflict/overlap prevention' })
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateAppointmentDto) {
    return this.appointmentsService.createAppointment(user.tenantId, user.userId, dto);
  }

  @Patch(':id')
  @RequirePermissions('appointments.update')
  @ApiOperation({ summary: 'Edit appointment metadata or room' })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateAppointmentDto,
  ) {
    return this.appointmentsService.updateAppointment(user.tenantId, user.userId, id, dto);
  }

  @Post(':id/reschedule')
  @RequirePermissions('appointments.update')
  @ApiOperation({ summary: 'Reschedule appointment with conflict verification' })
  reschedule(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: RescheduleAppointmentDto,
  ) {
    return this.appointmentsService.reschedule(user.tenantId, user.userId, id, dto);
  }

  @Post(':id/confirm')
  @RequirePermissions('appointments.update')
  confirm(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.appointmentsService.transitionStatus(
      user.tenantId,
      user.userId,
      id,
      AppointmentStatus.CONFIRMED,
    );
  }

  @Post(':id/check-in')
  @RequirePermissions('appointments.update')
  checkIn(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.appointmentsService.transitionStatus(
      user.tenantId,
      user.userId,
      id,
      AppointmentStatus.CHECKED_IN,
    );
  }

  @Post(':id/start')
  @RequirePermissions('appointments.update')
  start(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.appointmentsService.transitionStatus(
      user.tenantId,
      user.userId,
      id,
      AppointmentStatus.IN_CONSULTATION,
    );
  }

  @Post(':id/complete')
  @RequirePermissions('appointments.update')
  complete(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.appointmentsService.transitionStatus(
      user.tenantId,
      user.userId,
      id,
      AppointmentStatus.COMPLETED,
    );
  }

  @Post(':id/cancel')
  @RequirePermissions('appointments.cancel')
  cancel(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: CancelAppointmentDto,
  ) {
    return this.appointmentsService.transitionStatus(
      user.tenantId,
      user.userId,
      id,
      AppointmentStatus.CANCELLED,
      dto,
    );
  }

  @Post(':id/no-show')
  @RequirePermissions('appointments.cancel')
  noShow(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.appointmentsService.transitionStatus(
      user.tenantId,
      user.userId,
      id,
      AppointmentStatus.NO_SHOW,
    );
  }
}
