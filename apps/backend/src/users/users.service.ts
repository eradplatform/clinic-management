import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AccountStatus } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';
import { TenantsService } from '../tenants/tenants.service';
import {
  AdminResetPasswordDto,
  CreateRoleDto,
  CreateUserDto,
  UpdateRoleDto,
  UpdateUserDto,
} from './dto/users.dto';

const BCRYPT_ROUNDS = 12;

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantsService: TenantsService,
  ) {}

  listUsers(tenantId: string, branchId?: string) {
    return this.prisma.runInTenantContext(tenantId, null, (tx) =>
      tx.user.findMany({
        where: {
          tenantId,
          ...(branchId ? { branchId } : {}),
        },
        select: {
          id: true,
          username: true,
          email: true,
          fullName: true,
          fullNameAr: true,
          phone: true,
          branchId: true,
          roleId: true,
          isActive: true,
          status: true,
          mustChangePassword: true,
          lastLoginAt: true,
          createdAt: true,
          role: { select: { id: true, code: true, name: true, nameAr: true } },
          memberships: { where: { isActive: true }, select: { branchId: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
    );
  }

  async createUser(tenantId: string, actorUserId: string, dto: CreateUserDto) {
    await this.tenantsService.assertQuota(tenantId, 'users');

    const dup = await this.prisma.user.findFirst({
      where: {
        OR: [{ username: dto.username }, ...(dto.email ? [{ email: dto.email }] : [])],
      },
      select: { id: true },
    });
    if (dup) {
      throw new ConflictException({
        errorCode: 'DUPLICATE_USER',
        message: 'Username or email already exists',
      });
    }

    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);
    const pinHash = dto.pin ? await bcrypt.hash(dto.pin, BCRYPT_ROUNDS) : null;

    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const role = await tx.role.findFirst({ where: { id: dto.roleId, tenantId } });
      if (!role) throw new NotFoundException('Role not found in tenant');

      if (dto.branchId) {
        const branch = await tx.branch.findFirst({ where: { id: dto.branchId, tenantId } });
        if (!branch) throw new NotFoundException('Branch not found in tenant');
      }

      const user = await tx.user.create({
        data: {
          tenantId,
          branchId: dto.branchId ?? null,
          roleId: role.id,
          username: dto.username,
          email: dto.email ?? null,
          fullName: dto.fullName,
          fullNameAr: dto.fullNameAr ?? dto.fullName,
          phone: dto.phone ?? null,
          passwordHash,
          pinHash,
          mustChangePassword: dto.mustChangePassword ?? true,
          status: AccountStatus.ACTIVE,
        },
        select: {
          id: true,
          username: true,
          email: true,
          fullName: true,
          fullNameAr: true,
          branchId: true,
          roleId: true,
          status: true,
          mustChangePassword: true,
          createdAt: true,
        },
      });

      const targetBranchIds =
        dto.branchIds && dto.branchIds.length > 0 ? dto.branchIds : [dto.branchId ?? null];

      for (let i = 0; i < targetBranchIds.length; i++) {
        await tx.tenantMembership.create({
          data: {
            tenantId,
            userId: user.id,
            branchId: targetBranchIds[i],
            roleId: role.id,
            isDefault: i === 0,
            isActive: true,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          tenantId,
          branchId: dto.branchId ?? null,
          userId: actorUserId,
          action: 'USER_CREATED',
          entityType: 'USER',
          entityId: user.id,
          newValues: { username: user.username, roleId: role.id },
        },
      });

      return user;
    });
  }

  async updateUser(tenantId: string, actorUserId: string, userId: string, dto: UpdateUserDto) {
    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const existing = await tx.user.findFirst({ where: { id: userId, tenantId } });
      if (!existing) throw new NotFoundException('User not found in tenant');

      if (dto.roleId) {
        const role = await tx.role.findFirst({ where: { id: dto.roleId, tenantId } });
        if (!role) throw new NotFoundException('Role not found in tenant');
      }

      const data: any = {
        ...(dto.fullName !== undefined ? { fullName: dto.fullName } : {}),
        ...(dto.fullNameAr !== undefined ? { fullNameAr: dto.fullNameAr } : {}),
        ...(dto.email !== undefined ? { email: dto.email } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone } : {}),
        ...(dto.roleId !== undefined ? { roleId: dto.roleId } : {}),
        ...(dto.branchId !== undefined ? { branchId: dto.branchId } : {}),
      };

      if (dto.status === AccountStatus.SUSPENDED) {
        data.status = AccountStatus.SUSPENDED;
        data.isActive = false;
      } else if (dto.status === AccountStatus.ACTIVE || dto.unlock) {
        data.status = AccountStatus.ACTIVE;
        data.isActive = true;
        data.failedLoginAttempts = 0;
        data.lockedUntil = null;
      }

      const updated = await tx.user.update({
        where: { id: existing.id },
        data,
        select: {
          id: true,
          username: true,
          email: true,
          fullName: true,
          fullNameAr: true,
          branchId: true,
          roleId: true,
          isActive: true,
          status: true,
        },
      });

      if (dto.status === AccountStatus.SUSPENDED) {
        await tx.session.updateMany({
          where: { tenantId, userId: existing.id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }

      await tx.auditLog.create({
        data: {
          tenantId,
          userId: actorUserId,
          action: 'USER_UPDATED',
          entityType: 'USER',
          entityId: existing.id,
          newValues: { roleId: updated.roleId, status: updated.status },
        },
      });

      return updated;
    });
  }

  async resetUserPassword(
    tenantId: string,
    actorUserId: string,
    userId: string,
    dto: AdminResetPasswordDto,
  ) {
    const newHash = await bcrypt.hash(dto.temporaryPassword, BCRYPT_ROUNDS);
    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const existing = await tx.user.findFirst({ where: { id: userId, tenantId } });
      if (!existing) throw new NotFoundException('User not found');

      await tx.user.update({
        where: { id: existing.id },
        data: {
          passwordHash: newHash,
          mustChangePassword: dto.mustChangePassword ?? true,
          failedLoginAttempts: 0,
          lockedUntil: null,
          status: AccountStatus.ACTIVE,
        },
      });

      await tx.session.updateMany({
        where: { tenantId, userId: existing.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          userId: actorUserId,
          action: 'USER_PASSWORD_RESET_BY_ADMIN',
          entityType: 'USER',
          entityId: existing.id,
        },
      });

      return { reset: true };
    });
  }

  listPermissions() {
    return this.prisma.permission.findMany({ orderBy: [{ module: 'asc' }, { code: 'asc' }] });
  }

  listRoles(tenantId: string) {
    return this.prisma.runInTenantContext(tenantId, null, (tx) =>
      tx.role.findMany({
        where: { tenantId },
        include: {
          permissions: { include: { permission: true } },
          _count: { select: { users: true } },
        },
        orderBy: [{ isSystem: 'desc' }, { name: 'asc' }],
      }),
    );
  }

  async createRole(tenantId: string, actorUserId: string, dto: CreateRoleDto) {
    const perms = await this.prisma.permission.findMany({
      where: { code: { in: dto.permissionCodes } },
    });
    if (perms.length === 0) {
      throw new BadRequestException('At least one valid permission code is required');
    }

    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const dup = await tx.role.findUnique({
        where: { tenantId_name: { tenantId, name: dto.name } },
      });
      if (dup) throw new ConflictException('Role name already exists');

      const role = await tx.role.create({
        data: {
          tenantId,
          name: dto.name,
          nameAr: dto.nameAr ?? dto.name,
          code: dto.code ?? dto.name.toUpperCase().replace(/[^A-Z0-9]+/g, '_'),
          description: dto.description,
          isSystem: false,
        },
      });

      await tx.rolePermission.createMany({
        data: perms.map((p) => ({ tenantId, roleId: role.id, permissionId: p.id })),
        skipDuplicates: true,
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          userId: actorUserId,
          action: 'ROLE_CREATED',
          entityType: 'ROLE',
          entityId: role.id,
          newValues: { name: role.name, permissions: dto.permissionCodes },
        },
      });

      return tx.role.findUnique({
        where: { id: role.id },
        include: { permissions: { include: { permission: true } } },
      });
    });
  }

  async updateRole(tenantId: string, actorUserId: string, roleId: string, dto: UpdateRoleDto) {
    const perms = dto.permissionCodes
      ? await this.prisma.permission.findMany({ where: { code: { in: dto.permissionCodes } } })
      : null;

    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const role = await tx.role.findFirst({ where: { id: roleId, tenantId } });
      if (!role) throw new NotFoundException('Role not found');

      await tx.role.update({
        where: { id: role.id },
        data: {
          ...(dto.name !== undefined ? { name: dto.name } : {}),
          ...(dto.nameAr !== undefined ? { nameAr: dto.nameAr } : {}),
          ...(dto.description !== undefined ? { description: dto.description } : {}),
        },
      });

      if (perms) {
        await tx.rolePermission.deleteMany({ where: { tenantId, roleId: role.id } });
        if (perms.length > 0) {
          await tx.rolePermission.createMany({
            data: perms.map((p) => ({ tenantId, roleId: role.id, permissionId: p.id })),
          });
        }
      }

      await tx.auditLog.create({
        data: {
          tenantId,
          userId: actorUserId,
          action: 'ROLE_UPDATED',
          entityType: 'ROLE',
          entityId: role.id,
          newValues: dto as any,
        },
      });

      return tx.role.findUnique({
        where: { id: role.id },
        include: { permissions: { include: { permission: true } } },
      });
    });
  }
}
