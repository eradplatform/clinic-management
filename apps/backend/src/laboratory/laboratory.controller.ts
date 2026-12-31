import {
  Body,
  Controller,
  Get,
  Param,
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
import {
  CreateLabRequestDto,
  CreateLabTestDto,
  EnterLabResultDto,
  ListLabRequestsQueryDto,
} from './dto/laboratory.dto';
import { LaboratoryService } from './laboratory.service';

@ApiTags('Laboratory')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, TenantBranchGuard, PermissionsGuard)
@Controller('laboratory')
export class LaboratoryController {
  constructor(private readonly laboratoryService: LaboratoryService) {}

  @Get('catalog')
  @RequirePermissions('laboratory.view')
  listCatalog(@CurrentUser() user: AuthenticatedUser) {
    return this.laboratoryService.listCatalog(user.tenantId);
  }

  @Post('catalog')
  @RequirePermissions('laboratory.approve')
  createTest(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateLabTestDto) {
    return this.laboratoryService.createTest(user.tenantId, dto);
  }

  @Get('requests')
  @RequirePermissions('laboratory.view')
  @ApiOperation({ summary: 'List laboratory requests and results' })
  listRequests(@CurrentUser() user: AuthenticatedUser, @Query() query: ListLabRequestsQueryDto) {
    return this.laboratoryService.listRequests(user.tenantId, query);
  }

  @Post('requests')
  @RequirePermissions('laboratory.request')
  createRequest(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateLabRequestDto) {
    return this.laboratoryService.createRequest(user.tenantId, user.userId, dto);
  }

  @Post('requests/:id/collect')
  @RequirePermissions('laboratory.collect')
  collectSample(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.laboratoryService.collectSample(user.tenantId, user.userId, id);
  }

  @Post('requests/:id/result')
  @RequirePermissions('laboratory.result')
  enterResult(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: EnterLabResultDto,
  ) {
    return this.laboratoryService.enterResult(user.tenantId, user.userId, id, dto);
  }

  @Post('requests/:id/review')
  @RequirePermissions('laboratory.approve')
  reviewResult(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.laboratoryService.reviewResult(user.tenantId, user.userId, id);
  }

  @Post('requests/:id/approve')
  @RequirePermissions('laboratory.approve')
  approveResult(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.laboratoryService.approveResult(user.tenantId, user.userId, id);
  }

  @Post('requests/:id/attachment')
  @RequirePermissions('laboratory.result')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file'))
  uploadAttachment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @UploadedFile() file: any,
  ) {
    return this.laboratoryService.uploadResultAttachment(user.tenantId, id, file);
  }

  @Get('requests/:id/attachment')
  @RequirePermissions('laboratory.view')
  async downloadAttachment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Res() res: Response,
  ) {
    const filePath = await this.laboratoryService.getResultAttachmentPath(user.tenantId, id);
    res.sendFile(filePath);
  }
}
