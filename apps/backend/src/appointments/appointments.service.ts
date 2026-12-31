import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AppointmentStatus, LeaveStatus, Prisma, QueueStatus } from '@prisma/client';
import { buildPaginatedResult } from '../common/pagination.dto';
import { PrismaService } from '../prisma/prisma.service';
import {
  CancelAppointmentDto,
  CreateAppointmentDto,
  ListAppointmentsQueryDto,
  RescheduleAppointmentDto,
  UpdateAppointmentDto,
} from './dto/appointments.dto';

const INACTIVE_STATUSES: AppointmentStatus[] = [
  AppointmentStatus.CANCELLED,
  AppointmentStatus.NO_SHOW,
  AppointmentStatus.WAITLISTED,
];

@Injectable()
export class AppointmentsService {
  constructor(private readonly prisma: PrismaService) {}

  async listAppointments(tenantId: string, query: ListAppointmentsQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 50;
    const skip = (page - 1) * limit;

    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const where: any = {
        tenantId,
        ...(query.branchId ? { branchId: query.branchId } : {}),
        ...(query.doctorId ? { doctorId: query.doctorId } : {}),
        ...(query.patientId ? { patientId: query.patientId } : {}),
        ...(query.status ? { status: query.status } : {}),
        ...(query.from || query.to
          ? {
              scheduledAt: {
                ...(query.from ? { gte: new Date(query.from) } : {}),
                ...(query.to ? { lte: new Date(query.to) } : {}),
              },
            }
          : {}),
        ...(query.search
          ? {
              OR: [
                { appointmentNumber: { contains: query.search, mode: 'insensitive' } },
                { patient: { fullName: { contains: query.search, mode: 'insensitive' } } },
                { patient: { patientNumber: { contains: query.search, mode: 'insensitive' } } },
              ],
            }
          : {}),
      };

      const [items, total] = await Promise.all([
        tx.appointment.findMany({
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
            doctor: {
              include: { user: { select: { id: true, fullName: true, fullNameAr: true } } },
            },
            branch: { select: { id: true, name: true, nameAr: true } },
            room: { select: { id: true, code: true, name: true, nameAr: true } },
            queueEntry: { select: { id: true, tokenCode: true, status: true } },
          },
          orderBy: { scheduledAt: query.sortOrder === 'desc' ? 'desc' : 'asc' },
          skip,
          take: limit,
        }),
        tx.appointment.count({ where }),
      ]);

      return buildPaginatedResult(items, total, page, limit);
    });
  }

  async getAppointment(tenantId: string, id: string) {
    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const appt = await tx.appointment.findFirst({
        where: { id, tenantId },
        include: {
          patient: true,
          doctor: { include: { user: { select: { id: true, fullName: true, fullNameAr: true } } } },
          branch: true,
          department: true,
          room: true,
          statusHistory: { orderBy: { createdAt: 'asc' } },
          queueEntry: true,
          consultation: true,
        },
      });
      if (!appt) throw new NotFoundException('Appointment not found');
      return appt;
    });
  }

  private async assertNoConflict(
    tx: Prisma.TransactionClient,
    params: {
      tenantId: string;
      doctorId: string;
      roomId: string | null;
      scheduledAt: Date;
      endAt: Date;
      excludeAppointmentId?: string;
    },
  ) {
    // PostgreSQL transaction-scoped advisory lock per doctor prevents concurrent double-booking races
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${params.doctorId}))`;
    if (params.roomId) {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${params.roomId}))`;
    }

    const leave = await tx.doctorLeave.findFirst({
      where: {
        tenantId: params.tenantId,
        doctorId: params.doctorId,
        status: LeaveStatus.APPROVED,
        startDate: { lte: params.endAt },
        endDate: { gte: params.scheduledAt },
      },
    });
    if (leave) {
      throw new ConflictException({
        errorCode: 'DOCTOR_ON_LEAVE',
        message: 'Doctor has an approved leave during the requested appointment time',
      });
    }

    const doctorOverlap = await tx.appointment.findFirst({
      where: {
        tenantId: params.tenantId,
        doctorId: params.doctorId,
        ...(params.excludeAppointmentId ? { id: { not: params.excludeAppointmentId } } : {}),
        status: { notIn: INACTIVE_STATUSES },
        scheduledAt: { lt: params.endAt },
        endAt: { gt: params.scheduledAt },
      },
      select: { id: true, appointmentNumber: true, scheduledAt: true, endAt: true },
    });
    if (doctorOverlap) {
      throw new ConflictException({
        errorCode: 'APPOINTMENT_DOCTOR_CONFLICT',
        message: `Doctor already has an overlapping appointment (${doctorOverlap.appointmentNumber})`,
      });
    }

    if (params.roomId) {
      const roomOverlap = await tx.appointment.findFirst({
        where: {
          tenantId: params.tenantId,
          roomId: params.roomId,
          ...(params.excludeAppointmentId ? { id: { not: params.excludeAppointmentId } } : {}),
          status: { notIn: INACTIVE_STATUSES },
          scheduledAt: { lt: params.endAt },
          endAt: { gt: params.scheduledAt },
        },
        select: { id: true, appointmentNumber: true },
      });
      if (roomOverlap) {
        throw new ConflictException({
          errorCode: 'APPOINTMENT_ROOM_CONFLICT',
          message: `Room is already booked for appointment (${roomOverlap.appointmentNumber})`,
        });
      }
    }
  }

  async createAppointment(tenantId: string, actorUserId: string, dto: CreateAppointmentDto) {
    const scheduledAt = new Date(dto.scheduledAt);
    if (Number.isNaN(scheduledAt.getTime())) {
      throw new BadRequestException('Invalid scheduledAt timestamp');
    }

    return this.prisma.runInTenantContext(tenantId, dto.branchId, async (tx) => {
      const [branch, patient, doctor] = await Promise.all([
        tx.branch.findFirst({ where: { id: dto.branchId, tenantId } }),
        tx.patient.findFirst({ where: { id: dto.patientId, tenantId, deletedAt: null } }),
        tx.doctorProfile.findFirst({ where: { id: dto.doctorId, tenantId, isActive: true } }),
      ]);
      if (!branch) throw new NotFoundException('Branch not found');
      if (!patient) throw new NotFoundException('Patient not found');
      if (!doctor) throw new NotFoundException('Doctor not found');

      const duration = dto.durationMinutes ?? doctor.consultationDurationMinutes;
      const endAt = new Date(scheduledAt.getTime() + duration * 60_000);
      const roomId = dto.roomId ?? doctor.defaultRoomId ?? null;

      if (!dto.waitlisted) {
        await this.assertNoConflict(tx, {
          tenantId,
          doctorId: doctor.id,
          roomId,
          scheduledAt,
          endAt,
        });
      }

      const count = await tx.appointment.count({ where: { tenantId } });
      const appointmentNumber = `APT-${String(count + 1).padStart(6, '0')}`;
      const status = dto.waitlisted ? AppointmentStatus.WAITLISTED : AppointmentStatus.SCHEDULED;

      const appt = await tx.appointment.create({
        data: {
          tenantId,
          branchId: dto.branchId,
          departmentId: dto.departmentId ?? doctor.departmentId ?? null,
          roomId,
          patientId: patient.id,
          doctorId: doctor.id,
          appointmentNumber,
          scheduledAt,
          endAt,
          durationMinutes: duration,
          status,
          reason: dto.reason,
          notes: dto.notes,
          createdBy: actorUserId,
        },
      });

      await tx.appointmentStatusHistory.create({
        data: {
          tenantId,
          appointmentId: appt.id,
          fromStatus: null,
          toStatus: status,
          reason: 'Booked',
          changedBy: actorUserId,
        },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          branchId: dto.branchId,
          userId: actorUserId,
          action: 'APPOINTMENT_CREATED',
          entityType: 'APPOINTMENT',
          entityId: appt.id,
          newValues: {
            appointmentNumber,
            doctorId: doctor.id,
            scheduledAt: scheduledAt.toISOString(),
          },
        },
      });

      return appt;
    });
  }

  async updateAppointment(
    tenantId: string,
    actorUserId: string,
    id: string,
    dto: UpdateAppointmentDto,
  ) {
    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const existing = await tx.appointment.findFirst({ where: { id, tenantId } });
      if (!existing) throw new NotFoundException('Appointment not found');

      if (
        dto.roomId &&
        dto.roomId !== existing.roomId &&
        !INACTIVE_STATUSES.includes(existing.status)
      ) {
        await this.assertNoConflict(tx, {
          tenantId,
          doctorId: existing.doctorId,
          roomId: dto.roomId,
          scheduledAt: existing.scheduledAt,
          endAt: existing.endAt,
          excludeAppointmentId: existing.id,
        });
      }

      return tx.appointment.update({ where: { id: existing.id }, data: dto });
    });
  }

  async reschedule(
    tenantId: string,
    actorUserId: string,
    id: string,
    dto: RescheduleAppointmentDto,
  ) {
    const scheduledAt = new Date(dto.scheduledAt);
    if (Number.isNaN(scheduledAt.getTime())) throw new BadRequestException('Invalid scheduledAt');

    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const existing = await tx.appointment.findFirst({ where: { id, tenantId } });
      if (!existing) throw new NotFoundException('Appointment not found');
      if (
        existing.status === AppointmentStatus.COMPLETED ||
        existing.status === AppointmentStatus.CANCELLED
      ) {
        throw new BadRequestException('Completed or cancelled appointments cannot be rescheduled');
      }

      const doctorId = dto.doctorId ?? existing.doctorId;
      const roomId = dto.roomId !== undefined ? dto.roomId : existing.roomId;
      const duration = dto.durationMinutes ?? existing.durationMinutes;
      const endAt = new Date(scheduledAt.getTime() + duration * 60_000);

      await this.assertNoConflict(tx, {
        tenantId,
        doctorId,
        roomId,
        scheduledAt,
        endAt,
        excludeAppointmentId: existing.id,
      });

      const updated = await tx.appointment.update({
        where: { id: existing.id },
        data: {
          doctorId,
          roomId,
          scheduledAt,
          endAt,
          durationMinutes: duration,
          status: AppointmentStatus.SCHEDULED,
        },
      });

      await tx.appointmentStatusHistory.create({
        data: {
          tenantId,
          appointmentId: existing.id,
          fromStatus: existing.status,
          toStatus: AppointmentStatus.SCHEDULED,
          reason: dto.reason ?? 'Rescheduled',
          changedBy: actorUserId,
        },
      });
      return updated;
    });
  }

  async transitionStatus(
    tenantId: string,
    actorUserId: string,
    id: string,
    toStatus: AppointmentStatus,
    dto?: CancelAppointmentDto,
  ) {
    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const existing = await tx.appointment.findFirst({ where: { id, tenantId } });
      if (!existing) throw new NotFoundException('Appointment not found');

      if (
        existing.status === AppointmentStatus.CANCELLED &&
        toStatus !== AppointmentStatus.SCHEDULED
      ) {
        throw new BadRequestException('Cancelled appointment cannot transition');
      }

      const updated = await tx.appointment.update({
        where: { id: existing.id },
        data: {
          status: toStatus,
          ...(toStatus === AppointmentStatus.CANCELLED
            ? { cancelReason: dto?.reason ?? null }
            : {}),
        },
      });

      await tx.appointmentStatusHistory.create({
        data: {
          tenantId,
          appointmentId: existing.id,
          fromStatus: existing.status,
          toStatus,
          reason: dto?.reason ?? null,
          changedBy: actorUserId,
        },
      });

      // Automatically enqueue patient on CHECKED_IN if not already queued
      if (toStatus === AppointmentStatus.CHECKED_IN) {
        const existingQueue = await tx.queueEntry.findUnique({
          where: { appointmentId: existing.id },
        });
        if (!existingQueue) {
          const today = new Date();
          const queueDate = new Date(
            Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()),
          );
          const maxRow = await tx.queueEntry.findFirst({
            where: { tenantId, branchId: existing.branchId, queueDate },
            orderBy: { queueNumber: 'desc' },
            select: { queueNumber: true },
          });
          const nextNum = (maxRow?.queueNumber ?? 0) + 1;
          await tx.queueEntry.create({
            data: {
              tenantId,
              branchId: existing.branchId,
              departmentId: existing.departmentId,
              roomId: existing.roomId,
              appointmentId: existing.id,
              patientId: existing.patientId,
              doctorId: existing.doctorId,
              queueDate,
              queueNumber: nextNum,
              tokenCode: `Q-${String(nextNum).padStart(3, '0')}`,
              status: QueueStatus.WAITING,
            },
          });
        }
      }

      if (toStatus === AppointmentStatus.CANCELLED || toStatus === AppointmentStatus.NO_SHOW) {
        await tx.queueEntry.updateMany({
          where: { tenantId, appointmentId: existing.id, status: QueueStatus.WAITING },
          data: { status: QueueStatus.CANCELLED },
        });
      }

      await tx.auditLog.create({
        data: {
          tenantId,
          branchId: existing.branchId,
          userId: actorUserId,
          action: `APPOINTMENT_${toStatus}`,
          entityType: 'APPOINTMENT',
          entityId: existing.id,
          oldValues: { status: existing.status },
          newValues: { status: toStatus, reason: dto?.reason },
        },
      });

      return updated;
    });
  }
}
