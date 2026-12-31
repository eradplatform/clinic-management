import { BadRequestException, Injectable } from '@nestjs/common';
import { ExpenseStatus, InvoiceStatus, Prisma } from '@prisma/client';
import * as ExcelJS from 'exceljs';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import PDFDocument = require('pdfkit');
import { addDec, dec, subDec } from '../common/decimal.util';
import { PrismaService } from '../prisma/prisma.service';

export type ClinicReportType =
  | 'patients'
  | 'appointments'
  | 'doctors'
  | 'branches'
  | 'revenue'
  | 'payments'
  | 'outstanding'
  | 'expenses'
  | 'profit-loss'
  | 'inventory'
  | 'services'
  | 'visits';

export const CLINIC_REPORT_TYPES: ClinicReportType[] = [
  'patients',
  'appointments',
  'doctors',
  'branches',
  'revenue',
  'payments',
  'outstanding',
  'expenses',
  'profit-loss',
  'inventory',
  'services',
  'visits',
];

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  private resolveRange(from?: string, to?: string) {
    const end = to ? new Date(to) : new Date();
    if (Number.isNaN(end.getTime())) throw new BadRequestException('Invalid "to" date');
    end.setHours(23, 59, 59, 999);

    const start = from ? new Date(from) : new Date(end.getTime() - 29 * 24 * 60 * 60 * 1000);
    if (Number.isNaN(start.getTime())) throw new BadRequestException('Invalid "from" date');
    start.setHours(0, 0, 0, 0);

    return { start, end };
  }

  async generateReport(
    tenantId: string,
    type: string,
    query: { from?: string; to?: string; branchId?: string },
  ) {
    if (!CLINIC_REPORT_TYPES.includes(type as ClinicReportType)) {
      throw new BadRequestException(`Unsupported report type "${type}"`);
    }
    const { start, end } = this.resolveRange(query.from, query.to);
    const branchId = query.branchId;
    const period = { from: start.toISOString(), to: end.toISOString() };

    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      switch (type as ClinicReportType) {
        case 'patients': {
          const rows = await tx.patient.findMany({
            where: {
              tenantId,
              deletedAt: null,
              ...(branchId ? { branchId } : {}),
              createdAt: { gte: start, lte: end },
            },
            orderBy: { createdAt: 'desc' },
            take: 500,
          });
          return {
            type,
            period,
            summary: {
              newPatients: rows.length,
              male: rows.filter((r) => r.gender === 'MALE').length,
              female: rows.filter((r) => r.gender === 'FEMALE').length,
              insured: rows.filter((r) => Boolean(r.insuranceNumber)).length,
            },
            rows: rows.map((p) => ({
              patientNumber: p.patientNumber,
              fullName: p.fullName,
              gender: p.gender,
              phone: p.phone,
              bloodGroup: p.bloodGroup ?? '-',
              insurance: p.insuranceProvider ?? '-',
              registeredAt: p.createdAt.toISOString().slice(0, 10),
            })),
          };
        }

        case 'appointments':
        case 'visits': {
          const rows = await tx.appointment.findMany({
            where: {
              tenantId,
              ...(branchId ? { branchId } : {}),
              scheduledAt: { gte: start, lte: end },
            },
            include: {
              patient: { select: { patientNumber: true, fullName: true } },
              doctor: { include: { user: { select: { fullName: true } } } },
              branch: { select: { name: true } },
            },
            orderBy: { scheduledAt: 'desc' },
            take: 500,
          });
          return {
            type,
            period,
            summary: {
              total: rows.length,
              completed: rows.filter((r) => r.status === 'COMPLETED').length,
              cancelled: rows.filter((r) => r.status === 'CANCELLED').length,
              noShow: rows.filter((r) => r.status === 'NO_SHOW').length,
            },
            rows: rows.map((a) => ({
              appointmentNumber: a.appointmentNumber,
              patient: a.patient.fullName,
              patientNumber: a.patient.patientNumber,
              doctor: a.doctor.user.fullName,
              branch: a.branch.name,
              scheduledAt: a.scheduledAt.toISOString(),
              status: a.status,
            })),
          };
        }

        case 'doctors': {
          const docs = await tx.doctorProfile.findMany({
            where: { tenantId, isActive: true },
            include: {
              user: { select: { fullName: true, fullNameAr: true } },
              appointments: {
                where: { scheduledAt: { gte: start, lte: end }, ...(branchId ? { branchId } : {}) },
              },
              consultations: {
                where: { startedAt: { gte: start, lte: end }, ...(branchId ? { branchId } : {}) },
              },
            },
          });
          return {
            type,
            period,
            summary: { totalDoctors: docs.length },
            rows: docs.map((d) => ({
              doctor: d.user.fullName,
              specialization: d.specialization,
              licenseNumber: d.licenseNumber,
              appointments: d.appointments.length,
              completedAppointments: d.appointments.filter((a) => a.status === 'COMPLETED').length,
              consultations: d.consultations.length,
              consultationFee: d.consultationFee.toFixed(2),
            })),
          };
        }

        case 'branches': {
          const branches = await tx.branch.findMany({ where: { tenantId, isActive: true } });
          const [payments, expenses, appts] = await Promise.all([
            tx.payment.findMany({ where: { tenantId, paidAt: { gte: start, lte: end } } }),
            tx.expense.findMany({
              where: {
                tenantId,
                status: ExpenseStatus.APPROVED,
                expenseDate: { gte: start, lte: end },
              },
            }),
            tx.appointment.findMany({ where: { tenantId, scheduledAt: { gte: start, lte: end } } }),
          ]);
          const rows = branches.map((b) => {
            const rev = payments
              .filter((p) => p.branchId === b.id)
              .reduce((s, p) => addDec(s, p.amount), new Prisma.Decimal(0));
            const exp = expenses
              .filter((e) => e.branchId === b.id)
              .reduce((s, e) => addDec(s, e.amount), new Prisma.Decimal(0));
            return {
              code: b.code,
              branch: b.name,
              appointments: appts.filter((a) => a.branchId === b.id).length,
              revenue: rev.toFixed(2),
              expenses: exp.toFixed(2),
              net: subDec(rev, exp).toFixed(2),
            };
          });
          return { type, period, summary: { branches: branches.length }, rows };
        }

        case 'revenue':
        case 'payments': {
          const payments = await tx.payment.findMany({
            where: {
              tenantId,
              ...(branchId ? { branchId } : {}),
              paidAt: { gte: start, lte: end },
            },
            include: {
              patient: { select: { patientNumber: true, fullName: true } },
              invoice: { select: { invoiceNumber: true } },
              branch: { select: { name: true } },
            },
            orderBy: { paidAt: 'desc' },
            take: 500,
          });
          const total = payments.reduce((s, p) => addDec(s, p.amount), new Prisma.Decimal(0));
          return {
            type,
            period,
            summary: { count: payments.length, totalCollected: total.toFixed(2) },
            rows: payments.map((p) => ({
              paymentNumber: p.paymentNumber,
              invoiceNumber: p.invoice.invoiceNumber,
              patient: p.patient.fullName,
              branch: p.branch.name,
              method: p.method,
              amount: p.amount.toFixed(2),
              paidAt: p.paidAt.toISOString(),
            })),
          };
        }

        case 'outstanding': {
          const invoices = await tx.invoice.findMany({
            where: {
              tenantId,
              ...(branchId ? { branchId } : {}),
              status: { in: [InvoiceStatus.ISSUED, InvoiceStatus.PARTIALLY_PAID] },
              balanceDue: { gt: 0 },
            },
            include: {
              patient: { select: { patientNumber: true, fullName: true, phone: true } },
              branch: { select: { name: true } },
            },
            orderBy: { balanceDue: 'desc' },
            take: 500,
          });
          const totalDue = invoices.reduce(
            (s, i) => addDec(s, i.balanceDue),
            new Prisma.Decimal(0),
          );
          return {
            type,
            period,
            summary: { openInvoices: invoices.length, totalOutstanding: totalDue.toFixed(2) },
            rows: invoices.map((i) => ({
              invoiceNumber: i.invoiceNumber,
              patient: i.patient.fullName,
              phone: i.patient.phone,
              branch: i.branch.name,
              totalAmount: i.totalAmount.toFixed(2),
              paidAmount: i.paidAmount.toFixed(2),
              balanceDue: i.balanceDue.toFixed(2),
            })),
          };
        }

        case 'expenses': {
          const expenses = await tx.expense.findMany({
            where: {
              tenantId,
              ...(branchId ? { branchId } : {}),
              expenseDate: { gte: start, lte: end },
            },
            include: {
              category: { select: { name: true } },
              branch: { select: { name: true } },
            },
            orderBy: { expenseDate: 'desc' },
            take: 500,
          });
          const total = expenses.reduce((s, e) => addDec(s, e.amount), new Prisma.Decimal(0));
          return {
            type,
            period,
            summary: { count: expenses.length, totalExpenses: total.toFixed(2) },
            rows: expenses.map((e) => ({
              expenseNumber: e.expenseNumber,
              title: e.title,
              category: e.category.name,
              branch: e.branch.name,
              method: e.paymentMethod,
              status: e.status,
              amount: e.amount.toFixed(2),
              date: e.expenseDate.toISOString().slice(0, 10),
            })),
          };
        }

        case 'profit-loss': {
          const [payments, refunds, expenses] = await Promise.all([
            tx.payment.aggregate({
              where: {
                tenantId,
                ...(branchId ? { branchId } : {}),
                paidAt: { gte: start, lte: end },
              },
              _sum: { amount: true },
            }),
            tx.refund.aggregate({
              where: {
                tenantId,
                ...(branchId ? { branchId } : {}),
                refundedAt: { gte: start, lte: end },
              },
              _sum: { amount: true },
            }),
            tx.expense.aggregate({
              where: {
                tenantId,
                ...(branchId ? { branchId } : {}),
                status: ExpenseStatus.APPROVED,
                expenseDate: { gte: start, lte: end },
              },
              _sum: { amount: true },
            }),
          ]);

          const grossRevenue = dec(payments._sum.amount);
          const totalRefunds = dec(refunds._sum.amount);
          const netRevenue = subDec(grossRevenue, totalRefunds);
          const totalExpenses = dec(expenses._sum.amount);
          const netProfit = subDec(netRevenue, totalExpenses);

          return {
            type,
            period,
            summary: {
              grossRevenue: grossRevenue.toFixed(2),
              refunds: totalRefunds.toFixed(2),
              netRevenue: netRevenue.toFixed(2),
              approvedExpenses: totalExpenses.toFixed(2),
              netProfit: netProfit.toFixed(2),
            },
            rows: [
              { lineItem: 'Gross Collected Revenue', amount: grossRevenue.toFixed(2) },
              { lineItem: 'Less: Refunds', amount: totalRefunds.negated().toFixed(2) },
              { lineItem: 'Net Clinic Revenue', amount: netRevenue.toFixed(2) },
              {
                lineItem: 'Less: Approved Operating Expenses',
                amount: totalExpenses.negated().toFixed(2),
              },
              { lineItem: 'Net Profit / (Loss)', amount: netProfit.toFixed(2) },
            ],
          };
        }

        case 'inventory': {
          const items = await tx.inventoryItem.findMany({
            where: { tenantId, deletedAt: null, isActive: true },
            include: {
              unit: { select: { symbol: true } },
              batches: { where: { quantity: { gt: 0 }, ...(branchId ? { branchId } : {}) } },
            },
          });
          const rows = items.map((item) => {
            const qty = item.batches.reduce((s, b) => addDec(s, b.quantity), new Prisma.Decimal(0));
            return {
              sku: item.sku,
              name: item.name,
              itemType: item.itemType,
              unit: item.unit.symbol,
              stockQty: qty.toFixed(2),
              reorderLevel: item.reorderLevel.toFixed(2),
              lowStock: qty.lte(item.reorderLevel) ? 'YES' : 'NO',
            };
          });
          return {
            type,
            period,
            summary: {
              totalItems: rows.length,
              lowStockCount: rows.filter((r) => r.lowStock === 'YES').length,
            },
            rows,
          };
        }

        case 'services': {
          const items = await tx.invoiceItem.findMany({
            where: {
              tenantId,
              serviceId: { not: null },
              invoice: { createdAt: { gte: start, lte: end }, ...(branchId ? { branchId } : {}) },
            },
            include: { service: { select: { code: true, name: true, serviceType: true } } },
          });
          const agg = new Map<
            string,
            { code: string; name: string; type: string; count: number; total: Prisma.Decimal }
          >();
          for (const row of items) {
            if (!row.service) continue;
            const cur = agg.get(row.service.code) ?? {
              code: row.service.code,
              name: row.service.name,
              type: row.service.serviceType,
              count: 0,
              total: new Prisma.Decimal(0),
            };
            cur.count += Number(row.quantity);
            cur.total = addDec(cur.total, row.totalAmount);
            agg.set(row.service.code, cur);
          }
          const rows = Array.from(agg.values()).map((r) => ({
            code: r.code,
            service: r.name,
            type: r.type,
            quantity: r.count,
            revenue: r.total.toFixed(2),
          }));
          return { type, period, summary: { distinctServices: rows.length }, rows };
        }
      }
    });
  }

  async exportExcel(
    tenantId: string,
    type: string,
    query: { from?: string; to?: string; branchId?: string },
  ): Promise<Buffer> {
    const report = await this.generateReport(tenantId, type, query);
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet(`ERAD_${type}`);

    if (report.rows.length > 0) {
      const headers = Object.keys(report.rows[0]);
      sheet.addRow(headers);
      sheet.getRow(1).font = { bold: true };
      for (const row of report.rows) {
        sheet.addRow(headers.map((h) => (row as any)[h]));
      }
    } else {
      sheet.addRow(['No records found for selected period']);
    }

    const buf = await workbook.xlsx.writeBuffer();
    return Buffer.from(buf);
  }

  async exportPdf(
    tenantId: string,
    type: string,
    query: { from?: string; to?: string; branchId?: string },
  ): Promise<Buffer> {
    const report = await this.generateReport(tenantId, type, query);
    const doc = new PDFDocument({ size: 'A4', margin: 36 });
    const chunks: Buffer[] = [];

    return new Promise((resolve, reject) => {
      doc.on('data', (c: Buffer) => chunks.push(c));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      doc.fontSize(16).text(`ERAD Clinic Report: ${type.toUpperCase()}`);
      doc
        .fontSize(9)
        .text(`Period: ${report.period.from.slice(0, 10)} to ${report.period.to.slice(0, 10)}`);
      doc.moveDown(0.6);

      doc.fontSize(11).text('Summary:');
      for (const [k, v] of Object.entries(report.summary)) {
        doc.fontSize(9).text(`  - ${k}: ${v}`);
      }
      doc.moveDown(0.8);

      doc.fontSize(11).text(`Records (${report.rows.length}):`);
      doc.moveDown(0.3);
      for (const row of report.rows.slice(0, 100)) {
        doc.fontSize(8).text(
          Object.entries(row)
            .map(([k, v]) => `${k}: ${v}`)
            .join(' | '),
        );
      }

      doc.end();
    });
  }
}
