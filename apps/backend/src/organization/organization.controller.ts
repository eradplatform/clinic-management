import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser, CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../auth/decorators/require-permissions.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { TenantBranchGuard } from '../auth/guards/tenant-branch.guard';
import {
  CreateBranchDto,
  CreateDepartmentDto,
  CreateRoomDto,
  UpdateBranchDto,
  UpdateDepartmentDto,
  UpdateRoomDto,
} from './dto/organization.dto';
import { OrganizationService } from './organization.service';

@ApiTags('Organization (Branches, Departments, Rooms)')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, TenantBranchGuard, PermissionsGuard)
@Controller()
export class OrganizationController {
  constructor(private readonly organizationService: OrganizationService) {}

  @Get('organization/current')
  @RequirePermissions('branches.view')
  @ApiOperation({
    summary: 'Get tenant organization overview with active branches, departments, and rooms',
  })
  overview(@CurrentUser() user: AuthenticatedUser) {
    return this.organizationService.getOverview(user.tenantId);
  }

  @Get('branches')
  @RequirePermissions('branches.view')
  @ApiOperation({ summary: 'List clinic branches' })
  listBranches(
    @CurrentUser() user: AuthenticatedUser,
    @Query('includeInactive') includeInactive?: string,
  ) {
    return this.organizationService.listBranches(user.tenantId, includeInactive === 'true');
  }

  @Post('branches')
  @RequirePermissions('branches.manage')
  @ApiOperation({ summary: 'Create clinic branch (enforces subscription quota)' })
  createBranch(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateBranchDto) {
    return this.organizationService.createBranch(user.tenantId, user.userId, dto);
  }

  @Patch('branches/:id')
  @RequirePermissions('branches.manage')
  @ApiOperation({ summary: 'Update clinic branch' })
  updateBranch(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateBranchDto,
  ) {
    return this.organizationService.updateBranch(user.tenantId, user.userId, id, dto);
  }

  @Get('departments')
  @RequirePermissions('branches.view')
  @ApiOperation({ summary: 'List medical departments' })
  listDepartments(@CurrentUser() user: AuthenticatedUser, @Query('branchId') branchId?: string) {
    return this.organizationService.listDepartments(user.tenantId, branchId);
  }

  @Post('departments')
  @RequirePermissions('branches.manage')
  @ApiOperation({ summary: 'Create medical department inside a branch' })
  createDepartment(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateDepartmentDto) {
    return this.organizationService.createDepartment(user.tenantId, user.userId, dto);
  }

  @Patch('departments/:id')
  @RequirePermissions('branches.manage')
  @ApiOperation({ summary: 'Update medical department' })
  updateDepartment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateDepartmentDto,
  ) {
    return this.organizationService.updateDepartment(user.tenantId, user.userId, id, dto);
  }

  @Get('rooms')
  @RequirePermissions('branches.view')
  @ApiOperation({ summary: 'List clinic rooms' })
  listRooms(
    @CurrentUser() user: AuthenticatedUser,
    @Query('branchId') branchId?: string,
    @Query('departmentId') departmentId?: string,
  ) {
    return this.organizationService.listRooms(user.tenantId, branchId, departmentId);
  }

  @Post('rooms')
  @RequirePermissions('branches.manage')
  @ApiOperation({ summary: 'Create consultation/procedure/lab room' })
  createRoom(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateRoomDto) {
    return this.organizationService.createRoom(user.tenantId, user.userId, dto);
  }

  @Patch('rooms/:id')
  @RequirePermissions('branches.manage')
  @ApiOperation({ summary: 'Update clinic room' })
  updateRoom(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateRoomDto,
  ) {
    return this.organizationService.updateRoom(user.tenantId, user.userId, id, dto);
  }
}
