import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser, CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../auth/decorators/require-permissions.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { TenantBranchGuard } from '../auth/guards/tenant-branch.guard';
import {
  CreateInventoryItemDto,
  CreateStockTransferDto,
  CreateSupplierDto,
  StockAdjustmentDto,
} from './dto/inventory.dto';
import { InventoryService } from './inventory.service';

@ApiTags('Medical Inventory & Suppliers')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, TenantBranchGuard, PermissionsGuard)
@Controller()
export class InventoryController {
  constructor(private readonly inventoryService: InventoryService) {}

  @Get('suppliers')
  @RequirePermissions('suppliers.view')
  listSuppliers(@CurrentUser() user: AuthenticatedUser) {
    return this.inventoryService.listSuppliers(user.tenantId);
  }

  @Post('suppliers')
  @RequirePermissions('suppliers.manage')
  createSupplier(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateSupplierDto) {
    return this.inventoryService.createSupplier(user.tenantId, dto);
  }

  @Get('inventory/categories')
  @RequirePermissions('inventory.view')
  listCategories(@CurrentUser() user: AuthenticatedUser) {
    return this.inventoryService.listCategories(user.tenantId);
  }

  @Get('inventory/units')
  @RequirePermissions('inventory.view')
  listUnits(@CurrentUser() user: AuthenticatedUser) {
    return this.inventoryService.listUnits(user.tenantId);
  }

  @Get('inventory/items')
  @RequirePermissions('inventory.view')
  @ApiOperation({ summary: 'List medicines, supplies, and stock balances' })
  listItems(
    @CurrentUser() user: AuthenticatedUser,
    @Query('branchId') branchId?: string,
    @Query('search') search?: string,
  ) {
    return this.inventoryService.listItems(user.tenantId, branchId, search);
  }

  @Post('inventory/items')
  @RequirePermissions('inventory.manage')
  createItem(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateInventoryItemDto) {
    return this.inventoryService.createItem(user.tenantId, user.userId, dto);
  }

  @Post('inventory/adjustments')
  @RequirePermissions('inventory.adjust')
  @ApiOperation({ summary: 'Record stock receipt, dispense, adjustment, or expiry write-off' })
  adjustStock(@CurrentUser() user: AuthenticatedUser, @Body() dto: StockAdjustmentDto) {
    return this.inventoryService.adjustStock(user.tenantId, user.userId, dto);
  }

  @Get('inventory/movements')
  @RequirePermissions('inventory.view')
  listMovements(
    @CurrentUser() user: AuthenticatedUser,
    @Query('branchId') branchId?: string,
    @Query('itemId') itemId?: string,
  ) {
    return this.inventoryService.listMovements(user.tenantId, branchId, itemId);
  }

  @Get('inventory/alerts')
  @RequirePermissions('inventory.view')
  @ApiOperation({ summary: 'Get low-stock items and near-expiry batches' })
  alerts(@CurrentUser() user: AuthenticatedUser, @Query('branchId') branchId?: string) {
    return this.inventoryService.getAlerts(user.tenantId, branchId);
  }

  @Get('inventory/transfers')
  @RequirePermissions('inventory.view')
  listTransfers(@CurrentUser() user: AuthenticatedUser) {
    return this.inventoryService.listTransfers(user.tenantId);
  }

  @Post('inventory/transfers')
  @RequirePermissions('inventory.transfer')
  createTransfer(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateStockTransferDto) {
    return this.inventoryService.createTransfer(user.tenantId, user.userId, dto);
  }

  @Post('inventory/transfers/:id/receive')
  @RequirePermissions('inventory.transfer')
  receiveTransfer(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.inventoryService.receiveTransfer(user.tenantId, user.userId, id);
  }
}
