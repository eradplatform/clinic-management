import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser, CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../auth/decorators/require-permissions.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { TenantBranchGuard } from '../auth/guards/tenant-branch.guard';
import {
  AmendMedicalRecordDto,
  CreateConsultationDto,
  RecordVitalSignsDto,
  UpdateDraftMedicalRecordDto,
} from './dto/medical-records.dto';
import { MedicalRecordsService } from './medical-records.service';

@ApiTags('EMR & Consultations')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, TenantBranchGuard, PermissionsGuard)
@Controller()
export class MedicalRecordsController {
  constructor(private readonly medicalRecordsService: MedicalRecordsService) {}

  @Get('consultations')
  @RequirePermissions('medical_records.view')
  @ApiOperation({ summary: 'List consultations and structured medical records' })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query('patientId') patientId?: string,
    @Query('doctorId') doctorId?: string,
  ) {
    return this.medicalRecordsService.listConsultations(user.tenantId, patientId, doctorId);
  }

  @Post('consultations')
  @RequirePermissions('medical_records.create')
  @ApiOperation({ summary: 'Start a new consultation and draft EMR' })
  createConsultation(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateConsultationDto) {
    return this.medicalRecordsService.createConsultation(user.tenantId, user.userId, dto);
  }

  @Post('consultations/:id/vitals')
  @RequirePermissions('medical_records.create')
  @ApiOperation({ summary: 'Record patient vital signs for a consultation' })
  recordVitals(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') consultationId: string,
    @Body() dto: RecordVitalSignsDto,
  ) {
    return this.medicalRecordsService.recordVitals(user.tenantId, user.userId, consultationId, dto);
  }

  @Get('medical-records/:id')
  @RequirePermissions('medical_records.view')
  @ApiOperation({
    summary: 'Get full structured medical record, diagnoses, vitals, and amendment history',
  })
  getOne(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.medicalRecordsService.getMedicalRecord(user.tenantId, id);
  }

  @Patch('medical-records/:id')
  @RequirePermissions('medical_records.create')
  @ApiOperation({ summary: 'Update draft medical record (blocked once finalized)' })
  updateDraft(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateDraftMedicalRecordDto,
  ) {
    return this.medicalRecordsService.updateDraft(user.tenantId, user.userId, id, dto);
  }

  @Post('medical-records/:id/finalize')
  @RequirePermissions('medical_records.create')
  @ApiOperation({ summary: 'Finalize and lock medical record' })
  finalize(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.medicalRecordsService.finalizeRecord(user.tenantId, user.userId, id);
  }

  @Post('medical-records/:id/amend')
  @RequirePermissions('medical_records.amend')
  @ApiOperation({ summary: 'Create audited amendment on a finalized medical record' })
  amend(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: AmendMedicalRecordDto,
  ) {
    return this.medicalRecordsService.amendRecord(user.tenantId, user.userId, id, dto);
  }
}
