import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { TenantsService } from '../tenants/tenants.service';
import {
  CreateBranchDto,
  CreateDepartmentDto,
  CreateRoomDto,
  UpdateBranchDto,
  UpdateDepartmentDto,
  UpdateRoomDto,
} from './dto/organization.dto';

@Injectable()
export class OrganizationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantsService: TenantsService,
  ) {}

  getOverview(tenantId: string) {
    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const [tenant, branches, departments, rooms] = await Promise.all([
        tx.tenant.findUnique({ where: { id: tenantId } }),
        tx.branch.findMany({
          where: { tenantId, isActive: true },
          orderBy: [{ isMain: 'desc' }, { name: 'asc' }],
        }),
        tx.department.findMany({ where: { tenantId, isActive: true }, orderBy: { name: 'asc' } }),
        tx.room.findMany({ where: { tenantId, isActive: true }, orderBy: { code: 'asc' } }),
      ]);
      return { tenant, branches, departments, rooms };
    });
  }

  listBranches(tenantId: string, includeInactive = false) {
    return this.prisma.runInTenantContext(tenantId, null, (tx) =>
      tx.branch.findMany({
        where: { tenantId, ...(includeInactive ? {} : { isActive: true }) },
        include: {
          _count: { select: { departments: true, rooms: true } },
        },
        orderBy: [{ isMain: 'desc' }, { createdAt: 'asc' }],
      }),
    );
  }

  async createBranch(tenantId: string, actorUserId: string, dto: CreateBranchDto) {
    await this.tenantsService.assertQuota(tenantId, 'branches');

    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const existing = await tx.branch.findUnique({
        where: { tenantId_code: { tenantId, code: dto.code } },
      });
      if (existing) {
        throw new ConflictException({
          errorCode: 'DUPLICATE_BRANCH_CODE',
          message: 'Branch code already exists',
        });
      }

      const branch = await tx.branch.create({
        data: {
          tenantId,
          code: dto.code,
          name: dto.name,
          nameAr: dto.nameAr,
          address: dto.address,
          phone: dto.phone,
          email: dto.email,
          timezone: dto.timezone ?? 'Asia/Riyadh',
          currency: dto.currency ?? 'SAR',
        },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          branchId: branch.id,
          userId: actorUserId,
          action: 'BRANCH_CREATED',
          entityType: 'BRANCH',
          entityId: branch.id,
          newValues: { code: branch.code, name: branch.name },
        },
      });

      return branch;
    });
  }

  async updateBranch(
    tenantId: string,
    actorUserId: string,
    branchId: string,
    dto: UpdateBranchDto,
  ) {
    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const branch = await tx.branch.findFirst({ where: { id: branchId, tenantId } });
      if (!branch) throw new NotFoundException('Branch not found');
      if (branch.isMain && dto.isActive === false) {
        throw new BadRequestException({
          errorCode: 'CANNOT_DEACTIVATE_MAIN_BRANCH',
          message: 'Main branch cannot be deactivated',
        });
      }

      const updated = await tx.branch.update({ where: { id: branch.id }, data: dto });
      await tx.auditLog.create({
        data: {
          tenantId,
          branchId: branch.id,
          userId: actorUserId,
          action: 'BRANCH_UPDATED',
          entityType: 'BRANCH',
          entityId: branch.id,
          oldValues: { name: branch.name, isActive: branch.isActive },
          newValues: dto as any,
        },
      });
      return updated;
    });
  }

  listDepartments(tenantId: string, branchId?: string) {
    return this.prisma.runInTenantContext(tenantId, branchId ?? null, (tx) =>
      tx.department.findMany({
        where: { tenantId, ...(branchId ? { branchId } : {}), isActive: true },
        include: { branch: { select: { id: true, name: true, nameAr: true, code: true } } },
        orderBy: { name: 'asc' },
      }),
    );
  }

  async createDepartment(tenantId: string, actorUserId: string, dto: CreateDepartmentDto) {
    return this.prisma.runInTenantContext(tenantId, dto.branchId, async (tx) => {
      const branch = await tx.branch.findFirst({ where: { id: dto.branchId, tenantId } });
      if (!branch) throw new NotFoundException('Branch not found in tenant');

      const dup = await tx.department.findUnique({
        where: { branchId_code: { branchId: dto.branchId, code: dto.code } },
      });
      if (dup) throw new ConflictException('Department code already exists in branch');

      const dept = await tx.department.create({
        data: {
          tenantId,
          branchId: dto.branchId,
          code: dto.code,
          name: dto.name,
          nameAr: dto.nameAr,
          description: dto.description,
        },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          branchId: dto.branchId,
          userId: actorUserId,
          action: 'DEPARTMENT_CREATED',
          entityType: 'DEPARTMENT',
          entityId: dept.id,
          newValues: { code: dept.code, name: dept.name },
        },
      });
      return dept;
    });
  }

  async updateDepartment(
    tenantId: string,
    actorUserId: string,
    id: string,
    dto: UpdateDepartmentDto,
  ) {
    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const dept = await tx.department.findFirst({ where: { id, tenantId } });
      if (!dept) throw new NotFoundException('Department not found');

      const updated = await tx.department.update({ where: { id: dept.id }, data: dto });
      await tx.auditLog.create({
        data: {
          tenantId,
          branchId: dept.branchId,
          userId: actorUserId,
          action: 'DEPARTMENT_UPDATED',
          entityType: 'DEPARTMENT',
          entityId: dept.id,
          newValues: dto as any,
        },
      });
      return updated;
    });
  }

  listRooms(tenantId: string, branchId?: string, departmentId?: string) {
    return this.prisma.runInTenantContext(tenantId, branchId ?? null, (tx) =>
      tx.room.findMany({
        where: {
          tenantId,
          isActive: true,
          ...(branchId ? { branchId } : {}),
          ...(departmentId ? { departmentId } : {}),
        },
        include: {
          branch: { select: { id: true, name: true, nameAr: true } },
          department: { select: { id: true, name: true, nameAr: true } },
        },
        orderBy: { code: 'asc' },
      }),
    );
  }

  async createRoom(tenantId: string, actorUserId: string, dto: CreateRoomDto) {
    return this.prisma.runInTenantContext(tenantId, dto.branchId, async (tx) => {
      const branch = await tx.branch.findFirst({ where: { id: dto.branchId, tenantId } });
      if (!branch) throw new NotFoundException('Branch not found in tenant');

      if (dto.departmentId) {
        const dept = await tx.department.findFirst({
          where: { id: dto.departmentId, branchId: dto.branchId, tenantId },
        });
        if (!dept) throw new NotFoundException('Department not found in branch');
      }

      const dup = await tx.room.findUnique({
        where: { branchId_code: { branchId: dto.branchId, code: dto.code } },
      });
      if (dup) throw new ConflictException('Room code already exists in branch');

      const room = await tx.room.create({
        data: {
          tenantId,
          branchId: dto.branchId,
          departmentId: dto.departmentId,
          code: dto.code,
          name: dto.name,
          nameAr: dto.nameAr,
          roomType: dto.roomType ?? 'CONSULTATION',
          floor: dto.floor,
        },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          branchId: dto.branchId,
          userId: actorUserId,
          action: 'ROOM_CREATED',
          entityType: 'ROOM',
          entityId: room.id,
          newValues: { code: room.code, name: room.name },
        },
      });
      return room;
    });
  }

  async updateRoom(tenantId: string, actorUserId: string, id: string, dto: UpdateRoomDto) {
    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const room = await tx.room.findFirst({ where: { id, tenantId } });
      if (!room) throw new NotFoundException('Room not found');

      if (dto.departmentId) {
        const dept = await tx.department.findFirst({
          where: { id: dto.departmentId, branchId: room.branchId, tenantId },
        });
        if (!dept) throw new NotFoundException('Department not found in room branch');
      }

      const updated = await tx.room.update({ where: { id: room.id }, data: dto });
      await tx.auditLog.create({
        data: {
          tenantId,
          branchId: room.branchId,
          userId: actorUserId,
          action: 'ROOM_UPDATED',
          entityType: 'ROOM',
          entityId: room.id,
          newValues: dto as any,
        },
      });
      return updated;
    });
  }
}
