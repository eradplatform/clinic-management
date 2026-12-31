import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { AuthenticatedUser, CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../auth/decorators/require-permissions.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { TenantBranchGuard } from '../auth/guards/tenant-branch.guard';
import { CreatePatientDto, ListPatientsQueryDto, UpdatePatientDto } from './dto/patients.dto';
import { PatientsService } from './patients.service';

@ApiTags('Patients')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, TenantBranchGuard, PermissionsGuard)
@Controller('patients')
export class PatientsController {
  constructor(private readonly patientsService: PatientsService) {}

  @Get()
  @RequirePermissions('patients.view')
  @ApiOperation({ summary: 'Search, filter, and paginate patients' })
  list(@CurrentUser() user: AuthenticatedUser, @Query() query: ListPatientsQueryDto) {
    return this.patientsService.listPatients(user.tenantId, query);
  }

  @Get('duplicates')
  @RequirePermissions('patients.view')
  @ApiOperation({
    summary: 'Check potential duplicate patient records by phone, nationalId, or name',
  })
  duplicates(
    @CurrentUser() user: AuthenticatedUser,
    @Query('phone') phone?: string,
    @Query('nationalId') nationalId?: string,
    @Query('fullName') fullName?: string,
  ) {
    return this.patientsService.findDuplicates(user.tenantId, phone, nationalId, fullName);
  }

  @Get(':id')
  @RequirePermissions('patients.view')
  @ApiOperation({ summary: 'Get patient clinical profile and attachments' })
  getOne(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.patientsService.getPatient(user.tenantId, id);
  }

  @Get(':id/timeline')
  @RequirePermissions('patients.view')
  @ApiOperation({ summary: 'Get patient complete clinical and billing timeline' })
  timeline(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.patientsService.getTimeline(user.tenantId, id);
  }

  @Post()
  @RequirePermissions('patients.create')
  @ApiOperation({ summary: 'Register new patient with duplicate detection' })
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreatePatientDto) {
    return this.patientsService.createPatient(user.tenantId, user.userId, user.branchId, dto);
  }

  @Patch(':id')
  @RequirePermissions('patients.update')
  @ApiOperation({ summary: 'Update patient profile' })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdatePatientDto,
  ) {
    return this.patientsService.updatePatient(user.tenantId, user.userId, id, dto);
  }

  @Delete(':id')
  @RequirePermissions('patients.delete')
  @ApiOperation({ summary: 'Archive patient record' })
  remove(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.patientsService.deletePatient(user.tenantId, user.userId, id);
  }

  @Post(':id/attachments')
  @RequirePermissions('patients.update')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file'))
  @ApiOperation({ summary: 'Upload validated patient attachment (PDF/PNG/JPEG/WEBP)' })
  uploadAttachment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @UploadedFile() file: any,
    @Body('category') category?: string,
    @Body('notes') notes?: string,
    @Body('consultationId') consultationId?: string,
  ) {
    return this.patientsService.uploadAttachment(user.tenantId, user.userId, id, file, {
      category,
      notes,
      consultationId,
    });
  }

  @Post(':id/photo')
  @RequirePermissions('patients.update')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file'))
  @ApiOperation({ summary: 'Upload patient profile photo' })
  uploadPhoto(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @UploadedFile() file: any,
  ) {
    return this.patientsService.uploadPhoto(user.tenantId, user.userId, id, file);
  }

  @Get(':id/attachments/:attachmentId/download')
  @RequirePermissions('patients.view')
  @ApiOperation({ summary: 'Download authorized patient attachment' })
  async downloadAttachment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Param('attachmentId') attachmentId: string,
    @Res() res: Response,
  ) {
    const { att, fullPath } = await this.patientsService.getAttachmentFile(
      user.tenantId,
      id,
      attachmentId,
    );
    res.setHeader('Content-Type', att.mimeType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${encodeURIComponent(att.fileName)}"`,
    );
    res.sendFile(fullPath);
  }
}
