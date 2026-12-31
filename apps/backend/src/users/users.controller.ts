import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser, CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../auth/decorators/require-permissions.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { TenantBranchGuard } from '../auth/guards/tenant-branch.guard';
import {
  AdminResetPasswordDto,
  CreateRoleDto,
  CreateUserDto,
  UpdateRoleDto,
  UpdateUserDto,
} from './dto/users.dto';
import { UsersService } from './users.service';

@ApiTags('Users & RBAC Roles')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, TenantBranchGuard, PermissionsGuard)
@Controller()
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('users')
  @RequirePermissions('users.view')
  @ApiOperation({ summary: 'List users in current tenant' })
  listUsers(@CurrentUser() user: AuthenticatedUser, @Query('branchId') branchId?: string) {
    return this.usersService.listUsers(user.tenantId, branchId);
  }

  @Post('users')
  @RequirePermissions('users.manage')
  @ApiOperation({ summary: 'Create clinic user with role and branch memberships' })
  createUser(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateUserDto) {
    return this.usersService.createUser(user.tenantId, user.userId, dto);
  }

  @Patch('users/:id')
  @RequirePermissions('users.manage')
  @ApiOperation({ summary: 'Update user, role, status, or unlock account' })
  updateUser(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateUserDto,
  ) {
    return this.usersService.updateUser(user.tenantId, user.userId, id, dto);
  }

  @Post('users/:id/reset-password')
  @RequirePermissions('users.manage')
  @ApiOperation({ summary: 'Reset user password and revoke active sessions' })
  resetPassword(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: AdminResetPasswordDto,
  ) {
    return this.usersService.resetUserPassword(user.tenantId, user.userId, id, dto);
  }

  @Get('permissions')
  @RequirePermissions('roles.view')
  @ApiOperation({ summary: 'List all RBAC permissions' })
  listPermissions() {
    return this.usersService.listPermissions();
  }

  @Get('roles')
  @RequirePermissions('roles.view')
  @ApiOperation({ summary: 'List tenant RBAC roles and permission bindings' })
  listRoles(@CurrentUser() user: AuthenticatedUser) {
    return this.usersService.listRoles(user.tenantId);
  }

  @Post('roles')
  @RequirePermissions('roles.manage')
  @ApiOperation({ summary: 'Create custom RBAC role' })
  createRole(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateRoleDto) {
    return this.usersService.createRole(user.tenantId, user.userId, dto);
  }

  @Patch('roles/:id')
  @RequirePermissions('roles.manage')
  @ApiOperation({ summary: 'Update role metadata or permission set' })
  updateRole(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateRoleDto,
  ) {
    return this.usersService.updateRole(user.tenantId, user.userId, id, dto);
  }
}
