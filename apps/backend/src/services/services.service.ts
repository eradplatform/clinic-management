import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { MedicalServiceType } from '@prisma/client';
import { dec } from '../common/decimal.util';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreateMedicalServiceDto,
  CreateServiceCategoryDto,
  UpdateMedicalServiceDto,
} from './dto/services.dto';

@Injectable()
export class ServicesService {
  constructor(private readonly prisma: PrismaService) {}

  listCategories(tenantId: string) {
    return this.prisma.runInTenantContext(tenantId, null, (tx) =>
      tx.serviceCategory.findMany({
        where: { tenantId, isActive: true },
        orderBy: { name: 'asc' },
      }),
    );
  }

  async createCategory(tenantId: string, dto: CreateServiceCategoryDto) {
    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const dup = await tx.serviceCategory.findUnique({
        where: { tenantId_name: { tenantId, name: dto.name } },
      });
      if (dup) throw new ConflictException('Service category already exists');
      return tx.serviceCategory.create({
        data: { tenantId, name: dto.name, nameAr: dto.nameAr ?? dto.name },
      });
    });
  }

  listServices(tenantId: string, serviceType?: MedicalServiceType, search?: string) {
    return this.prisma.runInTenantContext(tenantId, null, (tx) =>
      tx.medicalService.findMany({
        where: {
          tenantId,
          isActive: true,
          ...(serviceType ? { serviceType } : {}),
          ...(search
            ? {
                OR: [
                  { code: { contains: search, mode: 'insensitive' } },
                  { name: { contains: search, mode: 'insensitive' } },
                  { nameAr: { contains: search, mode: 'insensitive' } },
                ],
              }
            : {}),
        },
        include: { category: { select: { id: true, name: true, nameAr: true } } },
        orderBy: { name: 'asc' },
      }),
    );
  }

  async createService(tenantId: string, actorUserId: string, dto: CreateMedicalServiceDto) {
    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const dup = await tx.medicalService.findUnique({
        where: { tenantId_code: { tenantId, code: dto.code } },
      });
      if (dup) throw new ConflictException('Medical service code already exists');

      const service = await tx.medicalService.create({
        data: {
          tenantId,
          categoryId: dto.categoryId ?? null,
          code: dto.code,
          name: dto.name,
          nameAr: dto.nameAr ?? dto.name,
          serviceType: dto.serviceType ?? MedicalServiceType.CONSULTATION,
          price: dec(dto.price),
          taxRate: dec(dto.taxRate ?? '0'),
          durationMinutes: dto.durationMinutes ?? null,
          description: dto.description ?? null,
        },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          userId: actorUserId,
          action: 'MEDICAL_SERVICE_CREATED',
          entityType: 'MEDICAL_SERVICE',
          entityId: service.id,
          newValues: { code: service.code, price: service.price.toString() },
        },
      });
      return service;
    });
  }

  async updateService(
    tenantId: string,
    actorUserId: string,
    id: string,
    dto: UpdateMedicalServiceDto,
  ) {
    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const existing = await tx.medicalService.findFirst({ where: { id, tenantId } });
      if (!existing) throw new NotFoundException('Medical service not found');

      const updated = await tx.medicalService.update({
        where: { id: existing.id },
        data: {
          ...(dto.categoryId !== undefined ? { categoryId: dto.categoryId } : {}),
          ...(dto.name !== undefined ? { name: dto.name } : {}),
          ...(dto.nameAr !== undefined ? { nameAr: dto.nameAr } : {}),
          ...(dto.serviceType !== undefined ? { serviceType: dto.serviceType } : {}),
          ...(dto.price !== undefined ? { price: dec(dto.price) } : {}),
          ...(dto.taxRate !== undefined ? { taxRate: dec(dto.taxRate) } : {}),
          ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          userId: actorUserId,
          action: 'MEDICAL_SERVICE_UPDATED',
          entityType: 'MEDICAL_SERVICE',
          entityId: existing.id,
        },
      });
      return updated;
    });
  }
}
