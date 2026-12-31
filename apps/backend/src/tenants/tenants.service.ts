import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AccountStatus, OperatingMode, TenantStatus } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { BASELINE_ROLES, DEFAULT_PLANS, PERMISSION_CATALOG } from '../auth/rbac.constants';
import { PrismaService } from '../prisma/prisma.service';
import {
  RegisterTenantDto,
  UpdateSubscriptionDto,
  UpdateTenantProfileDto,
} from './dto/tenants.dto';

export type QuotaResource = 'branches' | 'users' | 'doctors' | 'patients' | 'devices';

const BCRYPT_ROUNDS = 12;

@Injectable()
export class TenantsService {
  constructor(private readonly prisma: PrismaService) {}

  listPlans() {
    return this.prisma.subscriptionPlan.findMany({
      where: { isActive: true },
      orderBy: { monthlyPrice: 'asc' },
    });
  }

  async ensureCatalogSeeded() {
    for (const plan of DEFAULT_PLANS) {
      await this.prisma.subscriptionPlan.upsert({
        where: { code: plan.code },
        update: {},
        create: {
          code: plan.code,
          name: plan.name,
          nameAr: plan.nameAr,
          maxBranches: plan.maxBranches,
          maxUsers: plan.maxUsers,
          maxDoctors: plan.maxDoctors,
          maxPatients: plan.maxPatients,
          maxDevices: plan.maxDevices,
          featuresJson: plan.featuresJson,
          monthlyPrice: plan.monthlyPrice,
          annualPrice: plan.annualPrice,
        },
      });
    }

    for (const perm of PERMISSION_CATALOG) {
      await this.prisma.permission.upsert({
        where: { code: perm.code },
        update: { module: perm.module, description: perm.description },
        create: perm,
      });
    }
  }

  async registerTenant(dto: RegisterTenantDto, ipAddress?: string) {
    await this.ensureCatalogSeeded();

    const planCode = (dto.planCode || 'STARTER').toUpperCase();
    const plan = await this.prisma.subscriptionPlan.findUnique({ where: { code: planCode } });
    if (!plan || !plan.isActive) {
      throw new BadRequestException({
        errorCode: 'INVALID_PLAN',
        message: `Subscription plan "${planCode}" is invalid or inactive`,
      });
    }

    const existingSlug = await this.prisma.tenant.findUnique({ where: { slug: dto.slug } });
    if (existingSlug) {
      throw new ConflictException({
        errorCode: 'DUPLICATE_TENANT_SLUG',
        message: `Tenant slug "${dto.slug}" is already registered`,
      });
    }

    const existingUser = await this.prisma.user.findFirst({
      where: {
        OR: [{ username: dto.adminUsername }, { email: dto.adminEmail }],
      },
    });
    if (existingUser) {
      throw new ConflictException({
        errorCode: 'DUPLICATE_USER',
        message: 'Admin username or email already exists',
      });
    }

    const allPerms = await this.prisma.permission.findMany();
    const permIdByCode = new Map(allPerms.map((p) => [p.code, p.id]));
    const passwordHash = await bcrypt.hash(dto.adminPassword, BCRYPT_ROUNDS);
    const currency = dto.currency ?? 'SAR';
    const timezone = dto.timezone ?? 'Asia/Riyadh';

    return this.prisma.$transaction(async (tx) => {
      const tenant = await tx.tenant.create({
        data: {
          slug: dto.slug,
          name: dto.tenantName,
          nameAr: dto.tenantNameAr ?? dto.tenantName,
          status: TenantStatus.ACTIVE,
          operatingMode: dto.operatingMode ?? OperatingMode.CLOUD,
          defaultCurrency: currency,
          defaultLocale: dto.locale ?? 'ar',
          timezone,
        },
      });

      const subscription = await tx.tenantSubscription.create({
        data: {
          tenantId: tenant.id,
          planId: plan.id,
          status: TenantStatus.ACTIVE,
        },
        include: { plan: true },
      });

      const branch = await tx.branch.create({
        data: {
          tenantId: tenant.id,
          code: 'MAIN',
          name: 'Main Clinic Branch',
          nameAr: 'الفرع الرئيسي',
          currency,
          timezone,
          isMain: true,
        },
      });

      const department = await tx.department.create({
        data: {
          tenantId: tenant.id,
          branchId: branch.id,
          code: 'GEN',
          name: 'General Medicine',
          nameAr: 'الطب العام',
        },
      });

      const room = await tx.room.create({
        data: {
          tenantId: tenant.id,
          branchId: branch.id,
          departmentId: department.id,
          code: 'RM-101',
          name: 'Consultation Room 1',
          nameAr: 'عيادة الاستشارة ١',
          roomType: 'CONSULTATION',
        },
      });

      let ownerRoleId = '';
      for (const roleDef of BASELINE_ROLES) {
        const role = await tx.role.create({
          data: {
            tenantId: tenant.id,
            code: roleDef.code,
            name: roleDef.name,
            nameAr: roleDef.nameAr,
            description: roleDef.description,
            isSystem: true,
          },
        });
        if (roleDef.code === 'TENANT_OWNER') {
          ownerRoleId = role.id;
        }
        const rolePerms = roleDef.permissions
          .map((code) => permIdByCode.get(code))
          .filter((id): id is string => Boolean(id))
          .map((permissionId) => ({ tenantId: tenant.id, roleId: role.id, permissionId }));
        if (rolePerms.length > 0) {
          await tx.rolePermission.createMany({ data: rolePerms, skipDuplicates: true });
        }
      }

      // Default healthcare catalog defaults
      await tx.serviceCategory.createMany({
        data: [
          { tenantId: tenant.id, name: 'Consultations', nameAr: 'الاستشارات الطبية' },
          { tenantId: tenant.id, name: 'Examinations', nameAr: 'الفحوصات السريرية' },
          { tenantId: tenant.id, name: 'Procedures', nameAr: 'الإجراءات الطبية' },
          { tenantId: tenant.id, name: 'Laboratory', nameAr: 'المختبر والتحاليل' },
          { tenantId: tenant.id, name: 'Imaging', nameAr: 'الأشعة والتصوير' },
        ],
      });

      await tx.expenseCategory.createMany({
        data: [
          { tenantId: tenant.id, name: 'Medical Supplies', nameAr: 'مستلزمات طبية' },
          { tenantId: tenant.id, name: 'Salaries & Compensation', nameAr: 'الرواتب والأجور' },
          { tenantId: tenant.id, name: 'Utilities & Rent', nameAr: 'الإيجار والمرافق' },
          { tenantId: tenant.id, name: 'Equipment Maintenance', nameAr: 'صيانة الأجهزة' },
        ],
      });

      await tx.unit.createMany({
        data: [
          { tenantId: tenant.id, code: 'BOX', name: 'Box', nameAr: 'علبة', symbol: 'box' },
          { tenantId: tenant.id, code: 'TAB', name: 'Tablet', nameAr: 'قرص', symbol: 'tab' },
          {
            tenantId: tenant.id,
            code: 'VIAL',
            name: 'Vial',
            nameAr: 'أمبول / قارورة',
            symbol: 'vial',
          },
          { tenantId: tenant.id, code: 'PCS', name: 'Piece', nameAr: 'قطعة', symbol: 'pcs' },
          { tenantId: tenant.id, code: 'ML', name: 'Milliliter', nameAr: 'مل', symbol: 'ml' },
        ],
      });

      await tx.inventoryCategory.createMany({
        data: [
          { tenantId: tenant.id, name: 'Medications', nameAr: 'الأدوية' },
          { tenantId: tenant.id, name: 'Consumables', nameAr: 'المستهلكات الطبية' },
          { tenantId: tenant.id, name: 'Lab Reagents', nameAr: 'محاليل المختبر' },
        ],
      });

      const adminUser = await tx.user.create({
        data: {
          tenantId: tenant.id,
          branchId: branch.id,
          roleId: ownerRoleId,
          username: dto.adminUsername,
          email: dto.adminEmail,
          fullName: dto.adminFullName,
          fullNameAr: dto.adminFullNameAr ?? dto.adminFullName,
          passwordHash,
          status: AccountStatus.ACTIVE,
        },
      });

      await tx.tenantMembership.create({
        data: {
          tenantId: tenant.id,
          userId: adminUser.id,
          branchId: null, // Access to all branches in tenant
          roleId: ownerRoleId,
          isDefault: true,
          isActive: true,
        },
      });

      await tx.auditLog.create({
        data: {
          tenantId: tenant.id,
          branchId: branch.id,
          userId: adminUser.id,
          action: 'TENANT_REGISTERED',
          entityType: 'TENANT',
          entityId: tenant.id,
          newValues: { slug: tenant.slug, planCode: plan.code },
          ipAddress: ipAddress ?? null,
        },
      });

      return {
        tenant,
        subscription,
        branch,
        department,
        room,
        adminUser: {
          id: adminUser.id,
          username: adminUser.username,
          email: adminUser.email,
          fullName: adminUser.fullName,
        },
      };
    });
  }

  async getCurrentTenant(tenantId: string) {
    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const tenant = await tx.tenant.findUnique({ where: { id: tenantId } });
      if (!tenant) {
        throw new NotFoundException('Tenant not found');
      }

      const subscription = await tx.tenantSubscription.findFirst({
        where: {
          tenantId,
          status: { in: [TenantStatus.ACTIVE, TenantStatus.TRIAL] },
        },
        include: { plan: true },
        orderBy: { createdAt: 'desc' },
      });

      const [branches, users, doctors, patients, devices] = await Promise.all([
        tx.branch.count({ where: { tenantId, isActive: true } }),
        tx.user.count({ where: { tenantId, isActive: true } }),
        tx.doctorProfile.count({ where: { tenantId, isActive: true } }),
        tx.patient.count({ where: { tenantId, isActive: true, deletedAt: null } }),
        tx.device.count({ where: { tenantId, isActive: true } }),
      ]);

      return {
        tenant,
        subscription,
        usage: { branches, users, doctors, patients, devices },
      };
    });
  }

  async updateProfile(tenantId: string, actorUserId: string, dto: UpdateTenantProfileDto) {
    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const updated = await tx.tenant.update({
        where: { id: tenantId },
        data: dto,
      });
      await tx.auditLog.create({
        data: {
          tenantId,
          userId: actorUserId,
          action: 'TENANT_PROFILE_UPDATED',
          entityType: 'TENANT',
          entityId: tenantId,
          newValues: dto as any,
        },
      });
      return updated;
    });
  }

  async updateSubscription(
    tenantId: string,
    actorUserId: string,
    dto: UpdateSubscriptionDto,
    ipAddress?: string,
  ) {
    const planCode = dto.planCode.toUpperCase();
    const plan = await this.prisma.subscriptionPlan.findUnique({ where: { code: planCode } });
    if (!plan || !plan.isActive) {
      throw new BadRequestException({
        errorCode: 'INVALID_PLAN',
        message: `Subscription plan "${planCode}" is invalid or inactive`,
      });
    }

    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      await tx.tenantSubscription.updateMany({
        where: { tenantId, status: { in: [TenantStatus.ACTIVE, TenantStatus.TRIAL] } },
        data: { status: TenantStatus.CANCELLED, endsAt: new Date() },
      });

      const subscription = await tx.tenantSubscription.create({
        data: {
          tenantId,
          planId: plan.id,
          status: TenantStatus.ACTIVE,
        },
        include: { plan: true },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          userId: actorUserId,
          action: 'SUBSCRIPTION_UPDATED',
          entityType: 'TENANT_SUBSCRIPTION',
          entityId: subscription.id,
          newValues: { planCode: plan.code },
          ipAddress: ipAddress ?? null,
        },
      });

      return subscription;
    });
  }

  async assertQuota(tenantId: string, resource: QuotaResource) {
    await this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const subscription = await tx.tenantSubscription.findFirst({
        where: {
          tenantId,
          status: { in: [TenantStatus.ACTIVE, TenantStatus.TRIAL] },
        },
        include: { plan: true },
        orderBy: { createdAt: 'desc' },
      });

      if (!subscription) {
        throw new ForbiddenException({
          errorCode: 'PLAN_ENTITLEMENT_REQUIRED',
          message: 'No active subscription found for tenant',
        });
      }

      let current = 0;
      let limit = 0;
      switch (resource) {
        case 'branches':
          current = await tx.branch.count({ where: { tenantId, isActive: true } });
          limit = subscription.plan.maxBranches;
          break;
        case 'users':
          current = await tx.user.count({ where: { tenantId, isActive: true } });
          limit = subscription.plan.maxUsers;
          break;
        case 'doctors':
          current = await tx.doctorProfile.count({ where: { tenantId, isActive: true } });
          limit = subscription.plan.maxDoctors;
          break;
        case 'patients':
          current = await tx.patient.count({
            where: { tenantId, isActive: true, deletedAt: null },
          });
          limit = subscription.plan.maxPatients;
          break;
        case 'devices':
          current = await tx.device.count({ where: { tenantId, isActive: true } });
          limit = subscription.plan.maxDevices;
          break;
      }

      if (current >= limit) {
        throw new ForbiddenException({
          errorCode: 'PLAN_ENTITLEMENT_REQUIRED',
          message: `Subscription plan "${subscription.plan.code}" limit reached for ${resource} (${current}/${limit})`,
          resource,
          current,
          limit,
          planCode: subscription.plan.code,
        });
      }
    });
  }
}
