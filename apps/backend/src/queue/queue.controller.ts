import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser, CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../auth/decorators/require-permissions.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { TenantBranchGuard } from '../auth/guards/tenant-branch.guard';
import { EnqueuePatientDto, ListQueueQueryDto, UpdateQueueStatusDto } from './dto/queue.dto';
import { QueueService } from './queue.service';

@ApiTags('Clinic Queue')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, TenantBranchGuard, PermissionsGuard)
@Controller('queue')
export class QueueController {
  constructor(private readonly queueService: QueueService) {}

  @Get()
  @RequirePermissions('queue.view')
  @ApiOperation({ summary: 'List waiting/called/in-consultation/completed clinic queue' })
  list(@CurrentUser() user: AuthenticatedUser, @Query() query: ListQueueQueryDto) {
    return this.queueService.listQueue(user.tenantId, query);
  }

  @Post()
  @RequirePermissions('queue.manage')
  @ApiOperation({ summary: 'Add walk-in or appointment patient to daily clinic queue' })
  enqueue(@CurrentUser() user: AuthenticatedUser, @Body() dto: EnqueuePatientDto) {
    return this.queueService.enqueue(user.tenantId, user.userId, dto);
  }

  @Patch(':id/status')
  @RequirePermissions('queue.manage')
  @ApiOperation({ summary: 'Call, start consultation, skip, or complete queue entry' })
  updateStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateQueueStatusDto,
  ) {
    return this.queueService.updateStatus(user.tenantId, user.userId, id, dto);
  }
}
