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
import { ExpenseStatus } from '@prisma/client';
import { Response } from 'express';
import { AuthenticatedUser, CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../auth/decorators/require-permissions.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { TenantBranchGuard } from '../auth/guards/tenant-branch.guard';
import { ApproveExpenseDto, CreateExpenseCategoryDto, CreateExpenseDto } from './dto/expenses.dto';
import { ExpensesService } from './expenses.service';

@ApiTags('Expenses')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, TenantBranchGuard, PermissionsGuard)
@Controller('expenses')
export class ExpensesController {
  constructor(private readonly expensesService: ExpensesService) {}

  @Get('categories')
  @RequirePermissions('expenses.view')
  listCategories(@CurrentUser() user: AuthenticatedUser) {
    return this.expensesService.listCategories(user.tenantId);
  }

  @Post('categories')
  @RequirePermissions('expenses.manage')
  createCategory(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateExpenseCategoryDto) {
    return this.expensesService.createCategory(user.tenantId, dto);
  }

  @Get()
  @RequirePermissions('expenses.view')
  @ApiOperation({ summary: 'List branch expenses' })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query('branchId') branchId?: string,
    @Query('status') status?: ExpenseStatus,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.expensesService.listExpenses(user.tenantId, branchId, status, from, to);
  }

  @Post()
  @RequirePermissions('expenses.manage')
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateExpenseDto) {
    return this.expensesService.createExpense(user.tenantId, user.userId, dto);
  }

  @Post(':id/approve')
  @RequirePermissions('expenses.approve')
  approve(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: ApproveExpenseDto,
  ) {
    return this.expensesService.approveExpense(user.tenantId, user.userId, id, dto);
  }

  @Post(':id/attachment')
  @RequirePermissions('expenses.manage')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file'))
  uploadAttachment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @UploadedFile() file: any,
  ) {
    return this.expensesService.uploadAttachment(user.tenantId, user.userId, id, file);
  }

  @Get(':id/attachment')
  @RequirePermissions('expenses.view')
  async downloadAttachment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Res() res: Response,
  ) {
    const filePath = await this.expensesService.getAttachmentPath(user.tenantId, id);
    res.sendFile(filePath);
  }
}
