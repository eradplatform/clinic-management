import { Body, Controller, Get, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser, CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../auth/decorators/require-permissions.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { TenantBranchGuard } from '../auth/guards/tenant-branch.guard';
import {
  RegisterTenantDto,
  UpdateSubscriptionDto,
  UpdateTenantProfileDto,
} from './dto/tenants.dto';
import { TenantsService } from './tenants.service';

@ApiTags('Tenants & Plans')
@Controller()
export class TenantsController {
  constructor(private readonly tenantsService: TenantsService) {}

  @Get('plans')
  @ApiOperation({ summary: 'List active SaaS clinic subscription plans' })
  listPlans() {
    return this.tenantsService.listPlans();
  }

  @Post('tenants/register')
  @ApiOperation({ summary: 'Register an isolated multi-branch medical clinic tenant' })
  registerTenant(@Body() dto: RegisterTenantDto, @Req() req: any) {
    const ipAddress = req.ip || req.socket?.remoteAddress;
    return this.tenantsService.registerTenant(dto, ipAddress);
  }

  @Get('tenants/current')
  @UseGuards(JwtAuthGuard, TenantBranchGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Get current medical organization profile, subscription, and quota usage',
  })
  getCurrent(@CurrentUser() user: AuthenticatedUser) {
    return this.tenantsService.getCurrentTenant(user.tenantId);
  }

  @Patch('tenants/current')
  @UseGuards(JwtAuthGuard, TenantBranchGuard, PermissionsGuard)
  @RequirePermissions('settings.manage')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update organization profile and branding' })
  updateProfile(@CurrentUser() user: AuthenticatedUser, @Body() dto: UpdateTenantProfileDto) {
    return this.tenantsService.updateProfile(user.tenantId, user.userId, dto);
  }

  @Post('tenants/subscription')
  @UseGuards(JwtAuthGuard, TenantBranchGuard, PermissionsGuard)
  @RequirePermissions('settings.manage')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Switch active tenant subscription plan' })
  updateSubscription(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateSubscriptionDto,
    @Req() req: any,
  ) {
    return this.tenantsService.updateSubscription(user.tenantId, user.userId, dto, req.ip);
  }
}
