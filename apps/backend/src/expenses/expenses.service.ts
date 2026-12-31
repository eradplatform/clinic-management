import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ExpenseStatus } from '@prisma/client';
import { dec, roundMoney } from '../common/decimal.util';
import { resolveTenantUploadPath, saveValidatedUpload } from '../common/upload.util';
import { PrismaService } from '../prisma/prisma.service';
import { ApproveExpenseDto, CreateExpenseCategoryDto, CreateExpenseDto } from './dto/expenses.dto';

@Injectable()
export class ExpensesService {
  constructor(private readonly prisma: PrismaService) {}

  listCategories(tenantId: string) {
    return this.prisma.runInTenantContext(tenantId, null, (tx) =>
      tx.expenseCategory.findMany({
        where: { tenantId, isActive: true },
        orderBy: { name: 'asc' },
      }),
    );
  }

  async createCategory(tenantId: string, dto: CreateExpenseCategoryDto) {
    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const dup = await tx.expenseCategory.findUnique({
        where: { tenantId_name: { tenantId, name: dto.name } },
      });
      if (dup) throw new ConflictException('Expense category already exists');
      return tx.expenseCategory.create({
        data: { tenantId, name: dto.name, nameAr: dto.nameAr ?? dto.name },
      });
    });
  }

  listExpenses(
    tenantId: string,
    branchId?: string,
    status?: ExpenseStatus,
    from?: string,
    to?: string,
  ) {
    return this.prisma.runInTenantContext(tenantId, null, (tx) =>
      tx.expense.findMany({
        where: {
          tenantId,
          ...(branchId ? { branchId } : {}),
          ...(status ? { status } : {}),
          ...(from || to
            ? {
                expenseDate: {
                  ...(from ? { gte: new Date(from) } : {}),
                  ...(to ? { lte: new Date(to) } : {}),
                },
              }
            : {}),
        },
        include: {
          category: { select: { id: true, name: true, nameAr: true } },
          branch: { select: { id: true, name: true, nameAr: true } },
        },
        orderBy: { expenseDate: 'desc' },
        take: 200,
      }),
    );
  }

  async createExpense(tenantId: string, actorUserId: string, dto: CreateExpenseDto) {
    const amount = roundMoney(dec(dto.amount), 4);
    if (amount.lte(0)) throw new BadRequestException('Expense amount must be positive');

    return this.prisma.runInTenantContext(tenantId, dto.branchId, async (tx) => {
      const [branch, cat] = await Promise.all([
        tx.branch.findFirst({ where: { id: dto.branchId, tenantId } }),
        tx.expenseCategory.findFirst({ where: { id: dto.categoryId, tenantId } }),
      ]);
      if (!branch) throw new NotFoundException('Branch not found');
      if (!cat) throw new NotFoundException('Expense category not found');

      const count = await tx.expense.count({ where: { tenantId } });
      const expenseNumber = `EXP-${String(count + 1).padStart(6, '0')}`;

      const expense = await tx.expense.create({
        data: {
          tenantId,
          branchId: dto.branchId,
          categoryId: dto.categoryId,
          expenseNumber,
          title: dto.title,
          description: dto.description ?? null,
          amount,
          paymentMethod: dto.paymentMethod ?? 'CASH',
          referenceNo: dto.referenceNo ?? null,
          expenseDate: dto.expenseDate ? new Date(dto.expenseDate) : new Date(),
          createdBy: actorUserId,
        },
        include: { category: true, branch: true },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          branchId: dto.branchId,
          userId: actorUserId,
          action: 'EXPENSE_CREATED',
          entityType: 'EXPENSE',
          entityId: expense.id,
          newValues: { expenseNumber, amount: amount.toString() },
        },
      });
      return expense;
    });
  }

  async approveExpense(tenantId: string, actorUserId: string, id: string, dto: ApproveExpenseDto) {
    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const exp = await tx.expense.findFirst({ where: { id, tenantId } });
      if (!exp) throw new NotFoundException('Expense not found');

      const updated = await tx.expense.update({
        where: { id: exp.id },
        data: { status: dto.status, approvedBy: actorUserId, approvedAt: new Date() },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          branchId: exp.branchId,
          userId: actorUserId,
          action: `EXPENSE_${dto.status}`,
          entityType: 'EXPENSE',
          entityId: exp.id,
        },
      });
      return updated;
    });
  }

  async uploadAttachment(
    tenantId: string,
    actorUserId: string,
    expenseId: string,
    file: { originalname: string; mimetype: string; size: number; buffer: Buffer },
  ) {
    const saved = saveValidatedUpload(tenantId, 'expenses', file);
    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const exp = await tx.expense.findFirst({ where: { id: expenseId, tenantId } });
      if (!exp) throw new NotFoundException('Expense not found');

      return tx.expense.update({
        where: { id: exp.id },
        data: { attachmentPath: saved.storedFileName },
      });
    });
  }

  async getAttachmentPath(tenantId: string, expenseId: string) {
    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const exp = await tx.expense.findFirst({ where: { id: expenseId, tenantId } });
      if (!exp || !exp.attachmentPath) throw new NotFoundException('Attachment not found');
      return resolveTenantUploadPath(tenantId, 'expenses', exp.attachmentPath);
    });
  }
}
