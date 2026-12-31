import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { MedicalServiceType } from '@prisma/client';
import { AuthenticatedUser, CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../auth/decorators/require-permissions.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { TenantBranchGuard } from '../auth/guards/tenant-branch.guard';
import {
  CreateMedicalServiceDto,
  CreateServiceCategoryDto,
  UpdateMedicalServiceDto,
} from './dto/services.dto';
import { ServicesService } from './services.service';

@ApiTags('Medical Services')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, TenantBranchGuard, PermissionsGuard)
@Controller('services')
export class ServicesController {
  constructor(private readonly servicesService: ServicesService) {}

  @Get('categories')
  @RequirePermissions('services.view')
  listCategories(@CurrentUser() user: AuthenticatedUser) {
    return this.servicesService.listCategories(user.tenantId);
  }

  @Post('categories')
  @RequirePermissions('services.manage')
  createCategory(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateServiceCategoryDto) {
    return this.servicesService.createCategory(user.tenantId, dto);
  }

  @Get()
  @RequirePermissions('services.view')
  @ApiOperation({ summary: 'List medical services and configurable prices' })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query('serviceType') serviceType?: MedicalServiceType,
    @Query('search') search?: string,
  ) {
    return this.servicesService.listServices(user.tenantId, serviceType, search);
  }

  @Post()
  @RequirePermissions('services.manage')
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateMedicalServiceDto) {
    return this.servicesService.createService(user.tenantId, user.userId, dto);
  }

  @Patch(':id')
  @RequirePermissions('services.manage')
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateMedicalServiceDto,
  ) {
    return this.servicesService.updateService(user.tenantId, user.userId, id, dto);
  }
}
