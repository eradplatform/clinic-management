import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InvoiceStatus, Prisma } from '@prisma/client';
import { addDec, dec, divDec, maxZero, mulDec, roundMoney, subDec } from '../common/decimal.util';
import { buildPaginatedResult } from '../common/pagination.dto';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreateInvoiceDto,
  CreateRefundDto,
  ListInvoicesQueryDto,
  RecordPaymentDto,
} from './dto/billing.dto';

@Injectable()
export class BillingService {
  constructor(private readonly prisma: PrismaService) {}

  async listInvoices(tenantId: string, query: ListInvoicesQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 25;
    const skip = (page - 1) * limit;

    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const where: any = {
        tenantId,
        ...(query.branchId ? { branchId: query.branchId } : {}),
        ...(query.patientId ? { patientId: query.patientId } : {}),
        ...(query.status ? { status: query.status } : {}),
        ...(query.search
          ? {
              OR: [
                { invoiceNumber: { contains: query.search, mode: 'insensitive' } },
                { patient: { fullName: { contains: query.search, mode: 'insensitive' } } },
                { patient: { patientNumber: { contains: query.search, mode: 'insensitive' } } },
              ],
            }
          : {}),
      };

      const [items, total] = await Promise.all([
        tx.invoice.findMany({
          where,
          include: {
            patient: {
              select: {
                id: true,
                patientNumber: true,
                fullName: true,
                fullNameAr: true,
                phone: true,
              },
            },
            branch: { select: { id: true, name: true, nameAr: true } },
            _count: { select: { items: true, payments: true } },
          },
          orderBy: { createdAt: query.sortOrder === 'asc' ? 'asc' : 'desc' },
          skip,
          take: limit,
        }),
        tx.invoice.count({ where }),
      ]);

      return buildPaginatedResult(items, total, page, limit);
    });
  }

  async getInvoice(tenantId: string, id: string) {
    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const inv = await tx.invoice.findFirst({
        where: { id, tenantId },
        include: {
          tenant: true,
          branch: true,
          patient: true,
          items: { include: { service: true } },
          payments: { orderBy: { paidAt: 'desc' } },
          refunds: { orderBy: { refundedAt: 'desc' } },
        },
      });
      if (!inv) throw new NotFoundException('Invoice not found');
      return inv;
    });
  }

  async createInvoice(tenantId: string, actorUserId: string, dto: CreateInvoiceDto) {
    if (!dto.items || dto.items.length === 0) {
      throw new BadRequestException('Invoice must include at least one item');
    }

    return this.prisma.runInTenantContext(tenantId, dto.branchId, async (tx) => {
      if (dto.idempotencyKey) {
        const existing = await tx.invoice.findFirst({
          where: { tenantId, idempotencyKey: dto.idempotencyKey },
          include: { items: true, payments: true },
        });
        if (existing) return existing;
      }

      const [branch, patient] = await Promise.all([
        tx.branch.findFirst({ where: { id: dto.branchId, tenantId } }),
        tx.patient.findFirst({ where: { id: dto.patientId, tenantId, deletedAt: null } }),
      ]);
      if (!branch) throw new NotFoundException('Branch not found');
      if (!patient) throw new NotFoundException('Patient not found');

      let subtotal = new Prisma.Decimal(0);
      let itemsDiscount = new Prisma.Decimal(0);
      let taxTotal = new Prisma.Decimal(0);

      const preparedItems: Array<{
        tenantId: string;
        serviceId: string | null;
        inventoryItemId: string | null;
        description: string;
        descriptionAr: string | null;
        quantity: Prisma.Decimal;
        unitPrice: Prisma.Decimal;
        discountAmount: Prisma.Decimal;
        taxAmount: Prisma.Decimal;
        totalAmount: Prisma.Decimal;
      }> = [];

      for (const item of dto.items) {
        const qty = dec(item.quantity);
        if (qty.lte(0)) throw new BadRequestException('Item quantity must be greater than zero');
        const unitPrice = dec(item.unitPrice);
        const lineGross = roundMoney(mulDec(qty, unitPrice), 4);
        const lineDiscount = roundMoney(dec(item.discountAmount ?? '0'), 4);
        if (lineDiscount.gt(lineGross)) {
          throw new BadRequestException('Line discount cannot exceed line gross amount');
        }
        const taxable = subDec(lineGross, lineDiscount);
        const taxRate = dec(item.taxRate ?? '0');
        const lineTax = roundMoney(mulDec(taxable, divDec(taxRate, 100)), 4);
        const lineTotal = roundMoney(addDec(taxable, lineTax), 4);

        subtotal = addDec(subtotal, lineGross);
        itemsDiscount = addDec(itemsDiscount, lineDiscount);
        taxTotal = addDec(taxTotal, lineTax);

        preparedItems.push({
          tenantId,
          serviceId: item.serviceId ?? null,
          inventoryItemId: item.inventoryItemId ?? null,
          description: item.description,
          descriptionAr: item.descriptionAr ?? null,
          quantity: qty,
          unitPrice,
          discountAmount: lineDiscount,
          taxAmount: lineTax,
          totalAmount: lineTotal,
        });
      }

      const headerDiscount = roundMoney(dec(dto.invoiceDiscountAmount ?? '0'), 4);
      const totalDiscount = roundMoney(addDec(itemsDiscount, headerDiscount), 4);
      const netBeforeHeaderDiscount = addDec(subDec(subtotal, itemsDiscount), taxTotal);
      if (headerDiscount.gt(netBeforeHeaderDiscount)) {
        throw new BadRequestException('Invoice discount cannot exceed total amount');
      }
      const totalAmount = roundMoney(maxZero(subDec(netBeforeHeaderDiscount, headerDiscount)), 4);

      const count = await tx.invoice.count({ where: { tenantId } });
      const invoiceNumber = `INV-${String(count + 1).padStart(6, '0')}`;

      const invoice = await tx.invoice.create({
        data: {
          tenantId,
          branchId: dto.branchId,
          patientId: patient.id,
          appointmentId: dto.appointmentId ?? null,
          consultationId: dto.consultationId ?? null,
          invoiceNumber,
          status: totalAmount.isZero() ? InvoiceStatus.PAID : InvoiceStatus.ISSUED,
          subtotal: roundMoney(subtotal, 4),
          discountAmount: totalDiscount,
          taxAmount: roundMoney(taxTotal, 4),
          totalAmount,
          paidAmount: new Prisma.Decimal(0),
          refundedAmount: new Prisma.Decimal(0),
          balanceDue: totalAmount,
          dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
          notes: dto.notes ?? null,
          idempotencyKey: dto.idempotencyKey ?? null,
          createdBy: actorUserId,
          items: { create: preparedItems },
        },
        include: {
          items: true,
          patient: { select: { id: true, fullName: true, fullNameAr: true, patientNumber: true } },
        },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          branchId: dto.branchId,
          userId: actorUserId,
          action: 'INVOICE_CREATED',
          entityType: 'INVOICE',
          entityId: invoice.id,
          newValues: { invoiceNumber, totalAmount: invoice.totalAmount.toString() },
        },
      });

      return invoice;
    });
  }

  async recordPayment(
    tenantId: string,
    actorUserId: string,
    invoiceId: string,
    dto: RecordPaymentDto,
  ) {
    const amount = roundMoney(dec(dto.amount), 4);
    if (amount.lte(0)) {
      throw new BadRequestException('Payment amount must be greater than zero');
    }

    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      if (dto.idempotencyKey) {
        const dup = await tx.payment.findFirst({
          where: { tenantId, idempotencyKey: dto.idempotencyKey },
        });
        if (dup) {
          const inv = await tx.invoice.findUniqueOrThrow({ where: { id: dup.invoiceId } });
          return { payment: dup, invoice: inv };
        }
      }

      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${invoiceId}))`;

      const invoice = await tx.invoice.findFirst({ where: { id: invoiceId, tenantId } });
      if (!invoice) throw new NotFoundException('Invoice not found');
      if (invoice.status === InvoiceStatus.VOIDED || invoice.status === InvoiceStatus.REFUNDED) {
        throw new ConflictException('Cannot accept payment on voided or refunded invoice');
      }
      if (amount.gt(invoice.balanceDue)) {
        throw new BadRequestException({
          errorCode: 'PAYMENT_EXCEEDS_BALANCE',
          message: `Payment ${amount.toString()} exceeds remaining balance due ${invoice.balanceDue.toString()}`,
        });
      }

      const count = await tx.payment.count({ where: { tenantId } });
      const paymentNumber = `PAY-${String(count + 1).padStart(6, '0')}`;

      const payment = await tx.payment.create({
        data: {
          tenantId,
          branchId: invoice.branchId,
          invoiceId: invoice.id,
          patientId: invoice.patientId,
          paymentNumber,
          amount,
          method: dto.method,
          referenceNo: dto.referenceNo ?? null,
          notes: dto.notes ?? null,
          idempotencyKey: dto.idempotencyKey ?? null,
          receivedBy: actorUserId,
        },
      });

      const nextPaid = roundMoney(addDec(invoice.paidAmount, amount), 4);
      const nextDue = roundMoney(maxZero(subDec(invoice.balanceDue, amount)), 4);
      const nextStatus = nextDue.isZero() ? InvoiceStatus.PAID : InvoiceStatus.PARTIALLY_PAID;

      const updatedInvoice = await tx.invoice.update({
        where: { id: invoice.id },
        data: {
          paidAmount: nextPaid,
          balanceDue: nextDue,
          status: nextStatus,
        },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          branchId: invoice.branchId,
          userId: actorUserId,
          action: 'PAYMENT_RECORDED',
          entityType: 'PAYMENT',
          entityId: payment.id,
          newValues: {
            invoiceNumber: invoice.invoiceNumber,
            paymentNumber,
            amount: amount.toString(),
            method: dto.method,
            balanceDue: nextDue.toString(),
          },
        },
      });

      return { payment, invoice: updatedInvoice };
    });
  }

  async refundInvoice(
    tenantId: string,
    actorUserId: string,
    invoiceId: string,
    dto: CreateRefundDto,
  ) {
    const amount = roundMoney(dec(dto.amount), 4);
    if (amount.lte(0)) {
      throw new BadRequestException('Refund amount must be greater than zero');
    }

    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${invoiceId}))`;

      const invoice = await tx.invoice.findFirst({ where: { id: invoiceId, tenantId } });
      if (!invoice) throw new NotFoundException('Invoice not found');

      const refundable = subDec(invoice.paidAmount, invoice.refundedAmount);
      if (amount.gt(refundable)) {
        throw new BadRequestException({
          errorCode: 'REFUND_EXCEEDS_PAID',
          message: `Refund ${amount.toString()} exceeds refundable net paid amount ${refundable.toString()}`,
        });
      }

      const count = await tx.refund.count({ where: { tenantId } });
      const refundNumber = `REF-${String(count + 1).padStart(6, '0')}`;

      const refund = await tx.refund.create({
        data: {
          tenantId,
          branchId: invoice.branchId,
          invoiceId: invoice.id,
          paymentId: dto.paymentId ?? null,
          refundNumber,
          amount,
          method: dto.method,
          reason: dto.reason,
          refundedBy: actorUserId,
        },
      });

      const nextRefunded = roundMoney(addDec(invoice.refundedAmount, amount), 4);
      const netPaid = subDec(invoice.paidAmount, nextRefunded);
      const nextDue = roundMoney(maxZero(subDec(invoice.totalAmount, netPaid)), 4);
      const nextStatus = nextRefunded.gte(invoice.paidAmount)
        ? InvoiceStatus.REFUNDED
        : nextDue.isZero()
          ? InvoiceStatus.PAID
          : InvoiceStatus.PARTIALLY_PAID;

      const updatedInvoice = await tx.invoice.update({
        where: { id: invoice.id },
        data: {
          refundedAmount: nextRefunded,
          balanceDue: nextDue,
          status: nextStatus,
        },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          branchId: invoice.branchId,
          userId: actorUserId,
          action: 'REFUND_ISSUED',
          entityType: 'REFUND',
          entityId: refund.id,
          newValues: { refundNumber, amount: amount.toString(), reason: dto.reason },
        },
      });

      return { refund, invoice: updatedInvoice };
    });
  }

  async voidInvoice(tenantId: string, actorUserId: string, invoiceId: string) {
    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const invoice = await tx.invoice.findFirst({ where: { id: invoiceId, tenantId } });
      if (!invoice) throw new NotFoundException('Invoice not found');
      if (dec(invoice.paidAmount).gt(dec(invoice.refundedAmount))) {
        throw new ConflictException('Refund net paid amounts before voiding invoice');
      }

      const updated = await tx.invoice.update({
        where: { id: invoice.id },
        data: { status: InvoiceStatus.VOIDED, balanceDue: new Prisma.Decimal(0) },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          branchId: invoice.branchId,
          userId: actorUserId,
          action: 'INVOICE_VOIDED',
          entityType: 'INVOICE',
          entityId: invoice.id,
        },
      });
      return updated;
    });
  }

  listPayments(tenantId: string, branchId?: string, from?: string, to?: string) {
    return this.prisma.runInTenantContext(tenantId, null, (tx) =>
      tx.payment.findMany({
        where: {
          tenantId,
          ...(branchId ? { branchId } : {}),
          ...(from || to
            ? {
                paidAt: {
                  ...(from ? { gte: new Date(from) } : {}),
                  ...(to ? { lte: new Date(to) } : {}),
                },
              }
            : {}),
        },
        include: {
          patient: { select: { id: true, patientNumber: true, fullName: true, fullNameAr: true } },
          invoice: { select: { id: true, invoiceNumber: true, totalAmount: true } },
          branch: { select: { id: true, name: true, nameAr: true } },
        },
        orderBy: { paidAt: 'desc' },
        take: 200,
      }),
    );
  }

  async getCashSummary(tenantId: string, branchId?: string, from?: string, to?: string) {
    const start = from ? new Date(from) : new Date(new Date().setHours(0, 0, 0, 0));
    const end = to ? new Date(to) : new Date(new Date().setHours(23, 59, 59, 999));

    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const [payments, refunds, outstanding] = await Promise.all([
        tx.payment.findMany({
          where: {
            tenantId,
            ...(branchId ? { branchId } : {}),
            paidAt: { gte: start, lte: end },
          },
          select: { method: true, amount: true },
        }),
        tx.refund.findMany({
          where: {
            tenantId,
            ...(branchId ? { branchId } : {}),
            refundedAt: { gte: start, lte: end },
          },
          select: { method: true, amount: true },
        }),
        tx.invoice.aggregate({
          where: {
            tenantId,
            ...(branchId ? { branchId } : {}),
            status: { in: [InvoiceStatus.ISSUED, InvoiceStatus.PARTIALLY_PAID] },
          },
          _sum: { balanceDue: true },
        }),
      ]);

      const byMethod: Record<string, { collected: string; refunded: string; net: string }> = {};
      let totalCollected = new Prisma.Decimal(0);
      let totalRefunded = new Prisma.Decimal(0);

      for (const p of payments) {
        totalCollected = addDec(totalCollected, p.amount);
        const cur = byMethod[p.method] ?? { collected: '0', refunded: '0', net: '0' };
        cur.collected = addDec(cur.collected, p.amount).toFixed(2);
        byMethod[p.method] = cur;
      }

      for (const r of refunds) {
        totalRefunded = addDec(totalRefunded, r.amount);
        const cur = byMethod[r.method] ?? { collected: '0', refunded: '0', net: '0' };
        cur.refunded = addDec(cur.refunded, r.amount).toFixed(2);
        byMethod[r.method] = cur;
      }

      for (const key of Object.keys(byMethod)) {
        byMethod[key].net = subDec(byMethod[key].collected, byMethod[key].refunded).toFixed(2);
      }

      return {
        period: { from: start.toISOString(), to: end.toISOString() },
        totalCollected: totalCollected.toFixed(2),
        totalRefunded: totalRefunded.toFixed(2),
        netCollected: subDec(totalCollected, totalRefunded).toFixed(2),
        outstandingBalance: dec(outstanding._sum.balanceDue).toFixed(2),
        byMethod,
      };
    });
  }
}
