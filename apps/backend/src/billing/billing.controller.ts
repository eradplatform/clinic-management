import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser, CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../auth/decorators/require-permissions.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { TenantBranchGuard } from '../auth/guards/tenant-branch.guard';
import { BillingService } from './billing.service';
import {
  CreateInvoiceDto,
  CreateRefundDto,
  ListInvoicesQueryDto,
  RecordPaymentDto,
} from './dto/billing.dto';

@ApiTags('Billing & Payments')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, TenantBranchGuard, PermissionsGuard)
@Controller()
export class BillingController {
  constructor(private readonly billingService: BillingService) {}

  @Get('invoices')
  @RequirePermissions('invoices.view')
  @ApiOperation({ summary: 'List patient invoices with status, branch, and search filters' })
  listInvoices(@CurrentUser() user: AuthenticatedUser, @Query() query: ListInvoicesQueryDto) {
    return this.billingService.listInvoices(user.tenantId, query);
  }

  @Get('invoices/:id')
  @RequirePermissions('invoices.view')
  @ApiOperation({ summary: 'Get invoice details, items, payments, and refunds' })
  getInvoice(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.billingService.getInvoice(user.tenantId, id);
  }

  @Post('invoices')
  @RequirePermissions('invoices.create')
  @ApiOperation({ summary: 'Create patient invoice using decimal-safe calculations' })
  createInvoice(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateInvoiceDto) {
    return this.billingService.createInvoice(user.tenantId, user.userId, dto);
  }

  @Post('invoices/:id/payments')
  @RequirePermissions('payments.record')
  @ApiOperation({ summary: 'Record partial or full payment against an invoice' })
  recordPayment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: RecordPaymentDto,
  ) {
    return this.billingService.recordPayment(user.tenantId, user.userId, id, dto);
  }

  @Post('invoices/:id/refunds')
  @RequirePermissions('payments.refund')
  @ApiOperation({ summary: 'Issue refund against paid invoice amount' })
  refund(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: CreateRefundDto,
  ) {
    return this.billingService.refundInvoice(user.tenantId, user.userId, id, dto);
  }

  @Post('invoices/:id/void')
  @RequirePermissions('invoices.void')
  @ApiOperation({ summary: 'Void an unpaid invoice' })
  voidInvoice(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.billingService.voidInvoice(user.tenantId, user.userId, id);
  }

  @Get('payments')
  @RequirePermissions('payments.view')
  @ApiOperation({ summary: 'List payment transaction history' })
  listPayments(
    @CurrentUser() user: AuthenticatedUser,
    @Query('branchId') branchId?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.billingService.listPayments(user.tenantId, branchId, from, to);
  }

  @Get('payments/cash-summary')
  @RequirePermissions('payments.view')
  @ApiOperation({ summary: 'Get cash summary grouped by payment method and outstanding balance' })
  cashSummary(
    @CurrentUser() user: AuthenticatedUser,
    @Query('branchId') branchId?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.billingService.getCashSummary(user.tenantId, branchId, from, to);
  }
}
