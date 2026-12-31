import { Controller, Get, Param, Query, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { AuthenticatedUser, CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../auth/decorators/require-permissions.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { TenantBranchGuard } from '../auth/guards/tenant-branch.guard';
import { ReportsService } from './reports.service';

@ApiTags('Reports & Analytics')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, TenantBranchGuard, PermissionsGuard)
@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get(':type')
  @RequirePermissions('reports.view')
  @ApiOperation({ summary: 'Generate clinic operational or financial report' })
  getReport(
    @CurrentUser() user: AuthenticatedUser,
    @Param('type') type: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('branchId') branchId?: string,
  ) {
    return this.reportsService.generateReport(user.tenantId, type, { from, to, branchId });
  }

  @Get(':type/export/excel')
  @RequirePermissions('reports.export')
  @ApiOperation({ summary: 'Export report as Excel (.xlsx)' })
  async exportExcel(
    @CurrentUser() user: AuthenticatedUser,
    @Param('type') type: string,
    @Res() res: Response,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('branchId') branchId?: string,
  ) {
    const buffer = await this.reportsService.exportExcel(user.tenantId, type, {
      from,
      to,
      branchId,
    });
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader('Content-Disposition', `attachment; filename="erad-clinic-${type}.xlsx"`);
    res.send(buffer);
  }

  @Get(':type/export/pdf')
  @RequirePermissions('reports.export')
  @ApiOperation({ summary: 'Export report as PDF' })
  async exportPdf(
    @CurrentUser() user: AuthenticatedUser,
    @Param('type') type: string,
    @Res() res: Response,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('branchId') branchId?: string,
  ) {
    const buffer = await this.reportsService.exportPdf(user.tenantId, type, { from, to, branchId });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="erad-clinic-${type}.pdf"`);
    res.send(buffer);
  }
}
