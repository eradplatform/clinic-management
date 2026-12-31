import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { StaffType } from '@prisma/client';
import { AuthenticatedUser, CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../auth/decorators/require-permissions.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { TenantBranchGuard } from '../auth/guards/tenant-branch.guard';
import {
  CreateDoctorDto,
  CreateDoctorLeaveDto,
  CreateDoctorScheduleDto,
  CreateStaffDto,
  UpdateDoctorDto,
  UpdateDoctorLeaveStatusDto,
  UpdateStaffDto,
} from './dto/staff.dto';
import { StaffService } from './staff.service';

@ApiTags('Doctors & Staff')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, TenantBranchGuard, PermissionsGuard)
@Controller()
export class StaffController {
  constructor(private readonly staffService: StaffService) {}

  @Get('doctors')
  @RequirePermissions('doctors.view')
  @ApiOperation({ summary: 'List clinic doctors' })
  listDoctors(
    @CurrentUser() user: AuthenticatedUser,
    @Query('branchId') branchId?: string,
    @Query('search') search?: string,
  ) {
    return this.staffService.listDoctors(user.tenantId, branchId, search);
  }

  @Get('doctors/:id')
  @RequirePermissions('doctors.view')
  @ApiOperation({ summary: 'Get doctor profile, schedules, and leaves' })
  getDoctor(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.staffService.getDoctor(user.tenantId, id);
  }

  @Post('doctors')
  @RequirePermissions('doctors.manage')
  @ApiOperation({ summary: 'Create doctor profile (and optional user account)' })
  createDoctor(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateDoctorDto) {
    return this.staffService.createDoctor(user.tenantId, user.userId, dto);
  }

  @Patch('doctors/:id')
  @RequirePermissions('doctors.manage')
  @ApiOperation({ summary: 'Update doctor profile and branch assignments' })
  updateDoctor(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateDoctorDto,
  ) {
    return this.staffService.updateDoctor(user.tenantId, user.userId, id, dto);
  }

  @Post('doctors/:id/schedules')
  @RequirePermissions('doctors.manage')
  @ApiOperation({ summary: 'Add doctor working schedule' })
  addSchedule(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: CreateDoctorScheduleDto,
  ) {
    return this.staffService.addSchedule(user.tenantId, user.userId, id, dto);
  }

  @Delete('doctors/schedules/:scheduleId')
  @RequirePermissions('doctors.manage')
  @ApiOperation({ summary: 'Delete doctor working schedule' })
  deleteSchedule(@CurrentUser() user: AuthenticatedUser, @Param('scheduleId') scheduleId: string) {
    return this.staffService.deleteSchedule(user.tenantId, scheduleId);
  }

  @Post('doctors/:id/leaves')
  @RequirePermissions('doctors.manage')
  @ApiOperation({ summary: 'Create doctor leave request' })
  createLeave(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: CreateDoctorLeaveDto,
  ) {
    return this.staffService.createLeave(user.tenantId, user.userId, id, dto);
  }

  @Patch('doctors/leaves/:leaveId/status')
  @RequirePermissions('doctors.manage')
  @ApiOperation({ summary: 'Approve or reject doctor leave request' })
  updateLeaveStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('leaveId') leaveId: string,
    @Body() dto: UpdateDoctorLeaveStatusDto,
  ) {
    return this.staffService.updateLeaveStatus(user.tenantId, user.userId, leaveId, dto);
  }

  @Get('doctors/:id/availability')
  @RequirePermissions('appointments.view')
  @ApiOperation({ summary: 'Compute available appointment slots for a doctor on a given date' })
  getAvailability(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Query('date') date: string,
    @Query('branchId') branchId?: string,
  ) {
    return this.staffService.getAvailability(user.tenantId, id, date, branchId);
  }

  @Get('staff')
  @RequirePermissions('staff.view')
  @ApiOperation({ summary: 'List clinic staff (nurses, receptionists, accountants, lab techs)' })
  listStaff(
    @CurrentUser() user: AuthenticatedUser,
    @Query('branchId') branchId?: string,
    @Query('staffType') staffType?: StaffType,
  ) {
    return this.staffService.listStaff(user.tenantId, branchId, staffType);
  }

  @Post('staff')
  @RequirePermissions('staff.manage')
  @ApiOperation({ summary: 'Create clinic staff profile' })
  createStaff(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateStaffDto) {
    return this.staffService.createStaff(user.tenantId, user.userId, dto);
  }

  @Patch('staff/:id')
  @RequirePermissions('staff.manage')
  @ApiOperation({ summary: 'Update clinic staff profile' })
  updateStaff(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateStaffDto,
  ) {
    return this.staffService.updateStaff(user.tenantId, user.userId, id, dto);
  }
}
