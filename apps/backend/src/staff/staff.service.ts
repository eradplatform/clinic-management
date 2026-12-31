import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AccountStatus, AppointmentStatus, LeaveStatus, StaffType } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { dec } from '../common/decimal.util';
import { PrismaService } from '../prisma/prisma.service';
import { TenantsService } from '../tenants/tenants.service';
import {
  CreateDoctorDto,
  CreateDoctorLeaveDto,
  CreateDoctorScheduleDto,
  CreateStaffDto,
  UpdateDoctorDto,
  UpdateDoctorLeaveStatusDto,
  UpdateStaffDto,
} from './dto/staff.dto';

const BCRYPT_ROUNDS = 12;

@Injectable()
export class StaffService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantsService: TenantsService,
  ) {}

  listDoctors(tenantId: string, branchId?: string, search?: string) {
    return this.prisma.runInTenantContext(tenantId, null, (tx) =>
      tx.doctorProfile.findMany({
        where: {
          tenantId,
          isActive: true,
          ...(branchId
            ? {
                OR: [{ primaryBranchId: branchId }, { branches: { some: { branchId } } }],
              }
            : {}),
          ...(search
            ? {
                OR: [
                  { specialization: { contains: search, mode: 'insensitive' } },
                  { specializationAr: { contains: search, mode: 'insensitive' } },
                  { licenseNumber: { contains: search, mode: 'insensitive' } },
                  { user: { fullName: { contains: search, mode: 'insensitive' } } },
                  { user: { fullNameAr: { contains: search, mode: 'insensitive' } } },
                ],
              }
            : {}),
        },
        include: {
          user: {
            select: {
              id: true,
              username: true,
              email: true,
              fullName: true,
              fullNameAr: true,
              phone: true,
            },
          },
          primaryBranch: { select: { id: true, name: true, nameAr: true, code: true } },
          department: { select: { id: true, name: true, nameAr: true } },
          defaultRoom: { select: { id: true, name: true, nameAr: true, code: true } },
          branches: { include: { branch: { select: { id: true, name: true, nameAr: true } } } },
          schedules: {
            where: { isActive: true },
            orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
    );
  }

  async getDoctor(tenantId: string, doctorId: string) {
    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const doctor = await tx.doctorProfile.findFirst({
        where: { id: doctorId, tenantId },
        include: {
          user: {
            select: {
              id: true,
              username: true,
              email: true,
              fullName: true,
              fullNameAr: true,
              phone: true,
            },
          },
          primaryBranch: true,
          department: true,
          defaultRoom: true,
          branches: { include: { branch: true, room: true } },
          schedules: {
            where: { isActive: true },
            orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
          },
          leaves: { orderBy: { startDate: 'desc' }, take: 20 },
        },
      });
      if (!doctor) throw new NotFoundException('Doctor not found');
      return doctor;
    });
  }

  async createDoctor(tenantId: string, actorUserId: string, dto: CreateDoctorDto) {
    await this.tenantsService.assertQuota(tenantId, 'doctors');
    if (!dto.userId) {
      await this.tenantsService.assertQuota(tenantId, 'users');
      if (!dto.username || !dto.fullName || !dto.password) {
        throw new BadRequestException(
          'username, fullName, and password are required when userId is omitted',
        );
      }
      const dupUser = await this.prisma.user.findFirst({
        where: {
          OR: [{ username: dto.username }, ...(dto.email ? [{ email: dto.email }] : [])],
        },
      });
      if (dupUser) throw new ConflictException('Username or email already exists');
    }

    const passwordHash = dto.password ? await bcrypt.hash(dto.password, BCRYPT_ROUNDS) : null;

    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const branch = await tx.branch.findFirst({ where: { id: dto.primaryBranchId, tenantId } });
      if (!branch) throw new NotFoundException('Primary branch not found in tenant');

      const dupLic = await tx.doctorProfile.findUnique({
        where: { tenantId_licenseNumber: { tenantId, licenseNumber: dto.licenseNumber } },
      });
      if (dupLic) throw new ConflictException('Doctor license number already registered');

      let userId = dto.userId;
      if (!userId) {
        const doctorRole = await tx.role.findFirst({ where: { tenantId, code: 'DOCTOR' } });
        if (!doctorRole) throw new NotFoundException('DOCTOR role missing in tenant');

        const createdUser = await tx.user.create({
          data: {
            tenantId,
            branchId: dto.primaryBranchId,
            roleId: doctorRole.id,
            username: dto.username!,
            email: dto.email ?? null,
            fullName: dto.fullName!,
            fullNameAr: dto.fullNameAr ?? dto.fullName!,
            phone: dto.phone ?? null,
            passwordHash: passwordHash!,
            status: AccountStatus.ACTIVE,
          },
        });
        userId = createdUser.id;
        await tx.tenantMembership.create({
          data: {
            tenantId,
            userId,
            branchId: dto.primaryBranchId,
            roleId: doctorRole.id,
            isDefault: true,
          },
        });
      }

      const doctor = await tx.doctorProfile.create({
        data: {
          tenantId,
          userId,
          primaryBranchId: dto.primaryBranchId,
          departmentId: dto.departmentId ?? null,
          defaultRoomId: dto.defaultRoomId ?? null,
          specialization: dto.specialization,
          specializationAr: dto.specializationAr ?? dto.specialization,
          qualifications: dto.qualifications,
          licenseNumber: dto.licenseNumber,
          consultationFee: dec(dto.consultationFee),
          consultationDurationMinutes: dto.consultationDurationMinutes ?? 20,
          bio: dto.bio,
        },
      });

      const branchSet = new Set([dto.primaryBranchId, ...(dto.assignedBranchIds ?? [])]);
      for (const bId of branchSet) {
        await tx.doctorBranch.create({
          data: {
            tenantId,
            doctorId: doctor.id,
            branchId: bId,
            roomId: bId === dto.primaryBranchId ? (dto.defaultRoomId ?? null) : null,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          tenantId,
          branchId: dto.primaryBranchId,
          userId: actorUserId,
          action: 'DOCTOR_CREATED',
          entityType: 'DOCTOR',
          entityId: doctor.id,
          newValues: { licenseNumber: doctor.licenseNumber, specialization: doctor.specialization },
        },
      });

      return tx.doctorProfile.findUnique({
        where: { id: doctor.id },
        include: {
          user: { select: { id: true, fullName: true, fullNameAr: true, username: true } },
          branches: true,
        },
      });
    });
  }

  async updateDoctor(
    tenantId: string,
    actorUserId: string,
    doctorId: string,
    dto: UpdateDoctorDto,
  ) {
    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const doctor = await tx.doctorProfile.findFirst({ where: { id: doctorId, tenantId } });
      if (!doctor) throw new NotFoundException('Doctor not found');

      const updated = await tx.doctorProfile.update({
        where: { id: doctor.id },
        data: {
          ...(dto.primaryBranchId !== undefined ? { primaryBranchId: dto.primaryBranchId } : {}),
          ...(dto.departmentId !== undefined ? { departmentId: dto.departmentId } : {}),
          ...(dto.defaultRoomId !== undefined ? { defaultRoomId: dto.defaultRoomId } : {}),
          ...(dto.specialization !== undefined ? { specialization: dto.specialization } : {}),
          ...(dto.specializationAr !== undefined ? { specializationAr: dto.specializationAr } : {}),
          ...(dto.qualifications !== undefined ? { qualifications: dto.qualifications } : {}),
          ...(dto.consultationFee !== undefined
            ? { consultationFee: dec(dto.consultationFee) }
            : {}),
          ...(dto.consultationDurationMinutes !== undefined
            ? { consultationDurationMinutes: dto.consultationDurationMinutes }
            : {}),
          ...(dto.bio !== undefined ? { bio: dto.bio } : {}),
          ...(dto.isAvailable !== undefined ? { isAvailable: dto.isAvailable } : {}),
          ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        },
      });

      if (dto.assignedBranchIds) {
        await tx.doctorBranch.deleteMany({ where: { tenantId, doctorId: doctor.id } });
        for (const bId of new Set([updated.primaryBranchId, ...dto.assignedBranchIds])) {
          await tx.doctorBranch.create({ data: { tenantId, doctorId: doctor.id, branchId: bId } });
        }
      }

      await tx.auditLog.create({
        data: {
          tenantId,
          userId: actorUserId,
          action: 'DOCTOR_UPDATED',
          entityType: 'DOCTOR',
          entityId: doctor.id,
          newValues: dto as any,
        },
      });
      return updated;
    });
  }

  async addSchedule(
    tenantId: string,
    actorUserId: string,
    doctorId: string,
    dto: CreateDoctorScheduleDto,
  ) {
    if (dto.startTime >= dto.endTime) {
      throw new BadRequestException('startTime must be before endTime');
    }

    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const doctor = await tx.doctorProfile.findFirst({ where: { id: doctorId, tenantId } });
      if (!doctor) throw new NotFoundException('Doctor not found');

      const schedule = await tx.doctorSchedule.create({
        data: {
          tenantId,
          doctorId,
          branchId: dto.branchId,
          roomId: dto.roomId ?? null,
          dayOfWeek: dto.dayOfWeek,
          startTime: dto.startTime,
          endTime: dto.endTime,
          slotMinutes: dto.slotMinutes ?? doctor.consultationDurationMinutes,
        },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          branchId: dto.branchId,
          userId: actorUserId,
          action: 'DOCTOR_SCHEDULE_ADDED',
          entityType: 'DOCTOR_SCHEDULE',
          entityId: schedule.id,
          newValues: dto as any,
        },
      });
      return schedule;
    });
  }

  async deleteSchedule(tenantId: string, scheduleId: string) {
    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const existing = await tx.doctorSchedule.findFirst({ where: { id: scheduleId, tenantId } });
      if (!existing) throw new NotFoundException('Schedule not found');
      await tx.doctorSchedule.delete({ where: { id: existing.id } });
      return { deleted: true };
    });
  }

  async createLeave(
    tenantId: string,
    actorUserId: string,
    doctorId: string,
    dto: CreateDoctorLeaveDto,
  ) {
    const start = new Date(dto.startDate);
    const end = new Date(dto.endDate);
    if (end <= start) throw new BadRequestException('endDate must be after startDate');

    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const doctor = await tx.doctorProfile.findFirst({ where: { id: doctorId, tenantId } });
      if (!doctor) throw new NotFoundException('Doctor not found');

      const leave = await tx.doctorLeave.create({
        data: {
          tenantId,
          doctorId,
          branchId: dto.branchId ?? null,
          startDate: start,
          endDate: end,
          reason: dto.reason,
          status: LeaveStatus.PENDING,
        },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          userId: actorUserId,
          action: 'DOCTOR_LEAVE_REQUESTED',
          entityType: 'DOCTOR_LEAVE',
          entityId: leave.id,
          newValues: { doctorId, startDate: start.toISOString(), endDate: end.toISOString() },
        },
      });
      return leave;
    });
  }

  async updateLeaveStatus(
    tenantId: string,
    actorUserId: string,
    leaveId: string,
    dto: UpdateDoctorLeaveStatusDto,
  ) {
    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const leave = await tx.doctorLeave.findFirst({ where: { id: leaveId, tenantId } });
      if (!leave) throw new NotFoundException('Leave record not found');

      const updated = await tx.doctorLeave.update({
        where: { id: leave.id },
        data: { status: dto.status, approvedBy: actorUserId },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          userId: actorUserId,
          action: `DOCTOR_LEAVE_${dto.status}`,
          entityType: 'DOCTOR_LEAVE',
          entityId: leave.id,
        },
      });
      return updated;
    });
  }

  async getAvailability(tenantId: string, doctorId: string, dateStr: string, branchId?: string) {
    const dayStart = new Date(`${dateStr}T00:00:00.000Z`);
    if (Number.isNaN(dayStart.getTime())) {
      throw new BadRequestException('Invalid date parameter (expected YYYY-MM-DD)');
    }
    const dayEnd = new Date(`${dateStr}T23:59:59.999Z`);
    const dayOfWeek = dayStart.getUTCDay();

    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const doctor = await tx.doctorProfile.findFirst({ where: { id: doctorId, tenantId } });
      if (!doctor) throw new NotFoundException('Doctor not found');
      if (!doctor.isAvailable || !doctor.isActive) {
        return { date: dateStr, doctorId, available: false, slots: [] };
      }

      const [schedules, leaves, appointments] = await Promise.all([
        tx.doctorSchedule.findMany({
          where: {
            tenantId,
            doctorId,
            dayOfWeek,
            isActive: true,
            ...(branchId ? { branchId } : {}),
          },
        }),
        tx.doctorLeave.findMany({
          where: {
            tenantId,
            doctorId,
            status: LeaveStatus.APPROVED,
            startDate: { lte: dayEnd },
            endDate: { gte: dayStart },
          },
        }),
        tx.appointment.findMany({
          where: {
            tenantId,
            doctorId,
            scheduledAt: { gte: dayStart, lte: dayEnd },
            status: { notIn: [AppointmentStatus.CANCELLED, AppointmentStatus.NO_SHOW] },
          },
          select: { scheduledAt: true, endAt: true },
        }),
      ]);

      if (leaves.length > 0) {
        return { date: dateStr, doctorId, available: false, onLeave: true, slots: [] };
      }

      const slots: Array<{
        startTime: string;
        endTime: string;
        branchId: string;
        roomId: string | null;
      }> = [];
      for (const sched of schedules) {
        const [sh, sm] = sched.startTime.split(':').map(Number);
        const [eh, em] = sched.endTime.split(':').map(Number);
        let curMin = sh * 60 + sm;
        const endMin = eh * 60 + em;
        const step = sched.slotMinutes;

        while (curMin + step <= endMin) {
          const slotStart = new Date(dayStart.getTime() + curMin * 60_000);
          const slotEnd = new Date(slotStart.getTime() + step * 60_000);
          const overlaps = appointments.some((a) => a.scheduledAt < slotEnd && a.endAt > slotStart);
          if (!overlaps) {
            slots.push({
              startTime: slotStart.toISOString(),
              endTime: slotEnd.toISOString(),
              branchId: sched.branchId,
              roomId: sched.roomId,
            });
          }
          curMin += step;
        }
      }

      return { date: dateStr, doctorId, available: slots.length > 0, slots };
    });
  }

  // ---- STAFF PROFILES ----
  listStaff(tenantId: string, branchId?: string, staffType?: StaffType) {
    return this.prisma.runInTenantContext(tenantId, null, (tx) =>
      tx.staffProfile.findMany({
        where: {
          tenantId,
          isActive: true,
          ...(branchId ? { branchId } : {}),
          ...(staffType ? { staffType } : {}),
        },
        include: {
          user: {
            select: {
              id: true,
              username: true,
              email: true,
              fullName: true,
              fullNameAr: true,
              phone: true,
            },
          },
          branch: { select: { id: true, name: true, nameAr: true } },
          department: { select: { id: true, name: true, nameAr: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
    );
  }

  async createStaff(tenantId: string, actorUserId: string, dto: CreateStaffDto) {
    if (!dto.userId) {
      await this.tenantsService.assertQuota(tenantId, 'users');
      if (!dto.username || !dto.fullName || !dto.password) {
        throw new BadRequestException(
          'username, fullName, and password are required when userId is omitted',
        );
      }
      const dupUser = await this.prisma.user.findFirst({
        where: {
          OR: [{ username: dto.username }, ...(dto.email ? [{ email: dto.email }] : [])],
        },
      });
      if (dupUser) throw new ConflictException('Username or email already exists');
    }

    const passwordHash = dto.password ? await bcrypt.hash(dto.password, BCRYPT_ROUNDS) : null;

    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const branch = await tx.branch.findFirst({ where: { id: dto.branchId, tenantId } });
      if (!branch) throw new NotFoundException('Branch not found');

      const dupCode = await tx.staffProfile.findUnique({
        where: { tenantId_employeeCode: { tenantId, employeeCode: dto.employeeCode } },
      });
      if (dupCode) throw new ConflictException('Employee code already exists');

      let userId = dto.userId;
      if (!userId) {
        const roleCode = this.mapStaffTypeToRoleCode(dto.staffType);
        const role =
          (await tx.role.findFirst({ where: { tenantId, code: roleCode } })) ??
          (await tx.role.findFirst({ where: { tenantId } }));
        if (!role) throw new NotFoundException('Role missing in tenant');

        const user = await tx.user.create({
          data: {
            tenantId,
            branchId: dto.branchId,
            roleId: role.id,
            username: dto.username!,
            email: dto.email ?? null,
            fullName: dto.fullName!,
            fullNameAr: dto.fullNameAr ?? dto.fullName!,
            phone: dto.phone ?? null,
            passwordHash: passwordHash!,
            status: AccountStatus.ACTIVE,
          },
        });
        userId = user.id;
        await tx.tenantMembership.create({
          data: { tenantId, userId, branchId: dto.branchId, roleId: role.id, isDefault: true },
        });
      }

      const staff = await tx.staffProfile.create({
        data: {
          tenantId,
          userId,
          branchId: dto.branchId,
          departmentId: dto.departmentId ?? null,
          staffType: dto.staffType,
          employeeCode: dto.employeeCode,
          qualifications: dto.qualifications,
          licenseNumber: dto.licenseNumber,
          hireDate: dto.hireDate ? new Date(dto.hireDate) : null,
        },
        include: {
          user: { select: { id: true, username: true, fullName: true, fullNameAr: true } },
          branch: { select: { id: true, name: true, nameAr: true } },
        },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          branchId: dto.branchId,
          userId: actorUserId,
          action: 'STAFF_CREATED',
          entityType: 'STAFF',
          entityId: staff.id,
          newValues: { employeeCode: staff.employeeCode, staffType: staff.staffType },
        },
      });

      return staff;
    });
  }

  async updateStaff(tenantId: string, actorUserId: string, id: string, dto: UpdateStaffDto) {
    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const existing = await tx.staffProfile.findFirst({ where: { id, tenantId } });
      if (!existing) throw new NotFoundException('Staff profile not found');

      const updated = await tx.staffProfile.update({
        where: { id: existing.id },
        data: dto,
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          userId: actorUserId,
          action: 'STAFF_UPDATED',
          entityType: 'STAFF',
          entityId: existing.id,
          newValues: dto as any,
        },
      });
      return updated;
    });
  }

  private mapStaffTypeToRoleCode(type: StaffType): string {
    switch (type) {
      case StaffType.NURSE:
        return 'NURSE';
      case StaffType.RECEPTIONIST:
        return 'RECEPTIONIST';
      case StaffType.ACCOUNTANT:
        return 'ACCOUNTANT';
      case StaffType.ADMINISTRATOR:
        return 'ORG_ADMIN';
      case StaffType.LAB_TECHNICIAN:
        return 'LAB_TECHNICIAN';
      case StaffType.INVENTORY_MANAGER:
        return 'INVENTORY_MANAGER';
      default:
        return 'RECEPTIONIST';
    }
  }
}
