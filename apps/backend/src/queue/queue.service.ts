import { Injectable, NotFoundException } from '@nestjs/common';
import { AppointmentStatus, QueueStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { EnqueuePatientDto, ListQueueQueryDto, UpdateQueueStatusDto } from './dto/queue.dto';

@Injectable()
export class QueueService {
  constructor(private readonly prisma: PrismaService) {}

  private normalizeDate(dateStr?: string): Date {
    const d = dateStr ? new Date(dateStr) : new Date();
    return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  }

  listQueue(tenantId: string, query: ListQueueQueryDto) {
    const queueDate = this.normalizeDate(query.date);
    return this.prisma.runInTenantContext(tenantId, query.branchId ?? null, (tx) =>
      tx.queueEntry.findMany({
        where: {
          tenantId,
          queueDate,
          ...(query.branchId ? { branchId: query.branchId } : {}),
          ...(query.doctorId ? { doctorId: query.doctorId } : {}),
          ...(query.status ? { status: query.status } : {}),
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
          room: { select: { id: true, code: true, name: true, nameAr: true } },
          branch: { select: { id: true, name: true, nameAr: true } },
        },
        orderBy: [{ priority: 'desc' }, { queueNumber: 'asc' }],
      }),
    );
  }

  async enqueue(tenantId: string, actorUserId: string, dto: EnqueuePatientDto) {
    const queueDate = this.normalizeDate();
    return this.prisma.runInTenantContext(tenantId, dto.branchId, async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`${tenantId}:${dto.branchId}:${queueDate.toISOString()}`}))`;

      const [patient, doctor] = await Promise.all([
        tx.patient.findFirst({ where: { id: dto.patientId, tenantId, deletedAt: null } }),
        tx.doctorProfile.findFirst({ where: { id: dto.doctorId, tenantId, isActive: true } }),
      ]);
      if (!patient) throw new NotFoundException('Patient not found');
      if (!doctor) throw new NotFoundException('Doctor not found');

      const maxRow = await tx.queueEntry.findFirst({
        where: { tenantId, branchId: dto.branchId, queueDate },
        orderBy: { queueNumber: 'desc' },
        select: { queueNumber: true },
      });
      const nextNum = (maxRow?.queueNumber ?? 0) + 1;

      const entry = await tx.queueEntry.create({
        data: {
          tenantId,
          branchId: dto.branchId,
          departmentId: dto.departmentId ?? doctor.departmentId ?? null,
          roomId: dto.roomId ?? doctor.defaultRoomId ?? null,
          appointmentId: dto.appointmentId ?? null,
          patientId: patient.id,
          doctorId: doctor.id,
          queueDate,
          queueNumber: nextNum,
          tokenCode: `Q-${String(nextNum).padStart(3, '0')}`,
          priority: dto.priority ?? 'NORMAL',
          status: QueueStatus.WAITING,
          notes: dto.notes ?? null,
        },
        include: {
          patient: { select: { id: true, fullName: true, fullNameAr: true, patientNumber: true } },
          doctor: { include: { user: { select: { fullName: true, fullNameAr: true } } } },
          room: { select: { id: true, code: true, name: true, nameAr: true } },
        },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          branchId: dto.branchId,
          userId: actorUserId,
          action: 'QUEUE_ENQUEUED',
          entityType: 'QUEUE_ENTRY',
          entityId: entry.id,
          newValues: { tokenCode: entry.tokenCode, priority: entry.priority },
        },
      });

      return entry;
    });
  }

  async updateStatus(tenantId: string, actorUserId: string, id: string, dto: UpdateQueueStatusDto) {
    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const existing = await tx.queueEntry.findFirst({ where: { id, tenantId } });
      if (!existing) throw new NotFoundException('Queue entry not found');

      const now = new Date();
      const updated = await tx.queueEntry.update({
        where: { id: existing.id },
        data: {
          status: dto.status,
          ...(dto.roomId !== undefined ? { roomId: dto.roomId } : {}),
          ...(dto.doctorId !== undefined ? { doctorId: dto.doctorId } : {}),
          ...(dto.priority !== undefined ? { priority: dto.priority } : {}),
          ...(dto.status === QueueStatus.CALLED ? { calledAt: now } : {}),
          ...(dto.status === QueueStatus.IN_CONSULTATION ? { startedAt: now } : {}),
          ...(dto.status === QueueStatus.COMPLETED ? { completedAt: now } : {}),
        },
      });

      if (existing.appointmentId) {
        if (dto.status === QueueStatus.IN_CONSULTATION) {
          await tx.appointment.update({
            where: { id: existing.appointmentId },
            data: { status: AppointmentStatus.IN_CONSULTATION },
          });
        } else if (dto.status === QueueStatus.COMPLETED) {
          await tx.appointment.update({
            where: { id: existing.appointmentId },
            data: { status: AppointmentStatus.COMPLETED },
          });
        }
      }

      if (dto.status === QueueStatus.CALLED) {
        await tx.notification.create({
          data: {
            tenantId,
            title: `Queue Token ${existing.tokenCode} Called`,
            titleAr: `نداء الدور رقم ${existing.tokenCode}`,
            body: `Patient token ${existing.tokenCode} has been called for consultation.`,
            bodyAr: `يرجى توجه المريض صاحب الرقم ${existing.tokenCode} إلى غرفة الكشف.`,
            type: 'QUEUE_CALLED',
            entityType: 'QUEUE_ENTRY',
            entityId: existing.id,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          tenantId,
          branchId: existing.branchId,
          userId: actorUserId,
          action: `QUEUE_${dto.status}`,
          entityType: 'QUEUE_ENTRY',
          entityId: existing.id,
        },
      });

      return updated;
    });
  }
}
