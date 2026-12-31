import { Injectable } from '@nestjs/common';
import { AppointmentStatus, InvoiceStatus, Prisma, QueueStatus } from '@prisma/client';
import { addDec, dec, subDec } from '../common/decimal.util';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async getDashboard(tenantId: string, branchId?: string, from?: string, to?: string) {
    const now = new Date();
    const todayStart = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0),
    );
    const todayEnd = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 23, 59, 59, 999),
    );

    const rangeEnd = to ? new Date(to) : todayEnd;
    const rangeStart = from
      ? new Date(from)
      : new Date(rangeEnd.getTime() - 29 * 24 * 60 * 60 * 1000);

    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const branchFilter = branchId ? { branchId } : {};

      const [
        todaysAppointments,
        waitingPatients,
        completedConsultations,
        cancelledAppointments,
        totalPatients,
        newPatients,
        dailyPayments,
        dailyRefunds,
        outstandingAgg,
        periodPayments,
        periodAppointments,
        doctorAppts,
        branches,
        recentActivities,
        upcomingAppointments,
        unreadNotifications,
      ] = await Promise.all([
        tx.appointment.count({
          where: { tenantId, ...branchFilter, scheduledAt: { gte: todayStart, lte: todayEnd } },
        }),
        tx.queueEntry.count({
          where: {
            tenantId,
            ...branchFilter,
            queueDate: todayStart,
            status: { in: [QueueStatus.WAITING, QueueStatus.CALLED] },
          },
        }),
        tx.consultation.count({
          where: {
            tenantId,
            ...branchFilter,
            startedAt: { gte: todayStart, lte: todayEnd },
            status: { in: ['FINALIZED', 'AMENDED'] },
          },
        }),
        tx.appointment.count({
          where: {
            tenantId,
            ...branchFilter,
            scheduledAt: { gte: todayStart, lte: todayEnd },
            status: AppointmentStatus.CANCELLED,
          },
        }),
        tx.patient.count({
          where: { tenantId, ...(branchId ? { branchId } : {}), deletedAt: null, isActive: true },
        }),
        tx.patient.count({
          where: {
            tenantId,
            ...(branchId ? { branchId } : {}),
            deletedAt: null,
            createdAt: { gte: rangeStart, lte: rangeEnd },
          },
        }),
        tx.payment.aggregate({
          where: { tenantId, ...branchFilter, paidAt: { gte: todayStart, lte: todayEnd } },
          _sum: { amount: true },
        }),
        tx.refund.aggregate({
          where: { tenantId, ...branchFilter, refundedAt: { gte: todayStart, lte: todayEnd } },
          _sum: { amount: true },
        }),
        tx.invoice.aggregate({
          where: {
            tenantId,
            ...branchFilter,
            status: { in: [InvoiceStatus.ISSUED, InvoiceStatus.PARTIALLY_PAID] },
          },
          _sum: { balanceDue: true },
        }),
        tx.payment.findMany({
          where: { tenantId, ...branchFilter, paidAt: { gte: rangeStart, lte: rangeEnd } },
          select: { amount: true, paidAt: true, branchId: true },
        }),
        tx.appointment.findMany({
          where: { tenantId, ...branchFilter, scheduledAt: { gte: rangeStart, lte: rangeEnd } },
          select: { status: true, branchId: true, doctorId: true, scheduledAt: true },
        }),
        tx.doctorProfile.findMany({
          where: { tenantId, isActive: true },
          include: {
            user: { select: { fullName: true, fullNameAr: true } },
            _count: {
              select: {
                appointments: {
                  where: { scheduledAt: { gte: rangeStart, lte: rangeEnd } },
                },
                consultations: {
                  where: { startedAt: { gte: rangeStart, lte: rangeEnd } },
                },
              },
            },
          },
          take: 10,
        }),
        tx.branch.findMany({
          where: { tenantId, isActive: true },
          select: { id: true, name: true, nameAr: true, code: true },
        }),
        tx.auditLog.findMany({
          where: { tenantId, ...(branchId ? { branchId } : {}) },
          include: { user: { select: { fullName: true, fullNameAr: true, username: true } } },
          orderBy: { createdAt: 'desc' },
          take: 15,
        }),
        tx.appointment.findMany({
          where: {
            tenantId,
            ...branchFilter,
            scheduledAt: { gte: now },
            status: {
              in: [
                AppointmentStatus.SCHEDULED,
                AppointmentStatus.CONFIRMED,
                AppointmentStatus.CHECKED_IN,
              ],
            },
          },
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
            doctor: { include: { user: { select: { fullName: true, fullNameAr: true } } } },
            room: { select: { id: true, name: true, nameAr: true, code: true } },
          },
          orderBy: { scheduledAt: 'asc' },
          take: 10,
        }),
        tx.notification.count({ where: { tenantId, isRead: false } }),
      ]);

      const dailyRevenue = subDec(dailyPayments._sum.amount, dailyRefunds._sum.amount);
      const outstandingPayments = dec(outstandingAgg._sum.balanceDue);

      // Revenue chart series grouped by YYYY-MM-DD
      const revenueByDay = new Map<string, Prisma.Decimal>();
      for (const p of periodPayments) {
        const key = p.paidAt.toISOString().slice(0, 10);
        revenueByDay.set(key, addDec(revenueByDay.get(key), p.amount));
      }
      const revenueChart = Array.from(revenueByDay.entries())
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([date, amount]) => ({ date, amount: amount.toFixed(2) }));

      // Appointment stats breakdown
      const appointmentStats: Record<string, number> = {};
      for (const a of periodAppointments) {
        appointmentStats[a.status] = (appointmentStats[a.status] ?? 0) + 1;
      }

      // Branch performance
      const branchPerformance = branches.map((b) => {
        const bRev = periodPayments
          .filter((p) => p.branchId === b.id)
          .reduce((s, p) => addDec(s, p.amount), new Prisma.Decimal(0));
        const bAppts = periodAppointments.filter((a) => a.branchId === b.id).length;
        return {
          branchId: b.id,
          code: b.code,
          name: b.name,
          nameAr: b.nameAr,
          revenue: bRev.toFixed(2),
          appointments: bAppts,
        };
      });

      // Doctor performance
      const doctorPerformance = doctorAppts.map((d) => ({
        doctorId: d.id,
        name: d.user.fullName,
        nameAr: d.user.fullNameAr,
        specialization: d.specialization,
        specializationAr: d.specializationAr,
        appointments: d._count.appointments,
        consultations: d._count.consultations,
      }));

      return {
        kpis: {
          todaysAppointments,
          waitingPatients,
          completedConsultations,
          cancelledAppointments,
          totalPatients,
          newPatients,
          dailyRevenue: dailyRevenue.toFixed(2),
          outstandingPayments: outstandingPayments.toFixed(2),
          unreadNotifications,
        },
        revenueChart,
        appointmentStats,
        doctorPerformance,
        branchPerformance,
        recentActivities,
        upcomingAppointments,
      };
    });
  }
}
