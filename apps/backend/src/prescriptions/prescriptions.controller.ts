import { Body, Controller, Get, Param, Post, Query, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { AuthenticatedUser, CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../auth/decorators/require-permissions.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { TenantBranchGuard } from '../auth/guards/tenant-branch.guard';
import { CreatePrescriptionDto } from './dto/prescriptions.dto';
import { PrescriptionsService } from './prescriptions.service';

@ApiTags('Prescriptions')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, TenantBranchGuard, PermissionsGuard)
@Controller('prescriptions')
export class PrescriptionsController {
  constructor(private readonly prescriptionsService: PrescriptionsService) {}

  @Get()
  @RequirePermissions('prescriptions.view')
  @ApiOperation({ summary: 'List prescriptions by patient, doctor, or consultation' })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query('patientId') patientId?: string,
    @Query('doctorId') doctorId?: string,
    @Query('consultationId') consultationId?: string,
  ) {
    return this.prescriptionsService.listPrescriptions(
      user.tenantId,
      patientId,
      doctorId,
      consultationId,
    );
  }

  @Get(':id')
  @RequirePermissions('prescriptions.view')
  @ApiOperation({ summary: 'Get prescription details' })
  getOne(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.prescriptionsService.getPrescription(user.tenantId, id);
  }

  @Get(':id/print')
  @RequirePermissions('prescriptions.view')
  @ApiOperation({ summary: 'Get localized print-ready prescription payload (ar/en/bilingual)' })
  getPrintTemplate(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Query('lang') lang?: 'en' | 'ar' | 'bilingual',
  ) {
    return this.prescriptionsService.getPrintTemplate(user.tenantId, id, lang ?? 'bilingual');
  }

  @Get(':id/pdf')
  @RequirePermissions('prescriptions.view')
  @ApiOperation({ summary: 'Download prescription PDF' })
  async downloadPdf(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Res() res: Response,
  ) {
    const { fileName, buffer } = await this.prescriptionsService.generatePdfBuffer(
      user.tenantId,
      id,
    );
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${fileName}"`);
    res.send(buffer);
  }

  @Post()
  @RequirePermissions('prescriptions.create')
  @ApiOperation({ summary: 'Issue a new medical prescription' })
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreatePrescriptionDto) {
    return this.prescriptionsService.createPrescription(user.tenantId, user.userId, dto);
  }
}
