import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { OperatingMode } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  ValidateNested,
} from 'class-validator';
import { AppointmentsService } from '../appointments/appointments.service';
import { BillingService } from '../billing/billing.service';
import { InventoryService } from '../inventory/inventory.service';
import { PatientsService } from '../patients/patients.service';
import { PrismaService } from '../prisma/prisma.service';
import { TenantsService } from '../tenants/tenants.service';

export class RegisterDeviceDto {
  @ApiProperty()
  @IsUUID()
  branchId: string;

  @ApiProperty({ example: 'Reception-PC-01' })
  @IsString()
  @IsNotEmpty()
  deviceName: string;

  @ApiProperty({ example: 'windows' })
  @IsString()
  @IsNotEmpty()
  platform: string;

  @ApiPropertyOptional({ enum: OperatingMode, default: OperatingMode.HYBRID })
  @IsOptional()
  @IsEnum(OperatingMode)
  operatingMode?: OperatingMode;
}

export class SyncPushItemDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  idempotencyKey: string;

  @ApiProperty({ example: 'PATIENT_CREATE' })
  @IsString()
  @IsNotEmpty()
  entityType: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  entityId: string;

  @ApiProperty()
  @IsObject()
  payload: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  seq?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  opHash?: string;
}

export class SyncPushDto {
  @ApiProperty()
  @IsUUID()
  deviceId: string;

  @ApiProperty({ type: [SyncPushItemDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SyncPushItemDto)
  items: SyncPushItemDto[];
}

export class ResolveConflictDto {
  @ApiProperty({ example: 'DISMISSED' })
  @IsString()
  @IsNotEmpty()
  status: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  resolutionNotes?: string;
}

const PERMANENT_CODES = new Set([
  'POTENTIAL_DUPLICATE_PATIENT',
  'APPOINTMENT_DOCTOR_CONFLICT',
  'APPOINTMENT_ROOM_CONFLICT',
  'DOCTOR_ON_LEAVE',
  'PAYMENT_EXCEEDS_BALANCE',
  'INSUFFICIENT_STOCK',
  'FINALIZED_RECORD_IMMUTABLE',
  'DELETED_KEY',
  'VALIDATION_ERROR',
]);

@Injectable()
export class SyncService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantsService: TenantsService,
    private readonly patientsService: PatientsService,
    private readonly appointmentsService: AppointmentsService,
    private readonly billingService: BillingService,
    private readonly inventoryService: InventoryService,
  ) {}

  listDevices(tenantId: string) {
    return this.prisma.runInTenantContext(tenantId, null, (tx) =>
      tx.device.findMany({ where: { tenantId }, orderBy: { registeredAt: 'desc' } }),
    );
  }

  async registerDevice(tenantId: string, dto: RegisterDeviceDto) {
    await this.tenantsService.assertQuota(tenantId, 'devices');
    return this.prisma.runInTenantContext(tenantId, dto.branchId, async (tx) => {
      const branch = await tx.branch.findFirst({ where: { id: dto.branchId, tenantId } });
      if (!branch) throw new NotFoundException('Branch not found');

      return tx.device.create({
        data: {
          tenantId,
          branchId: dto.branchId,
          deviceName: dto.deviceName,
          platform: dto.platform,
          operatingMode: dto.operatingMode ?? OperatingMode.HYBRID,
        },
      });
    });
  }

  listConflicts(tenantId: string) {
    return this.prisma.runInTenantContext(tenantId, null, (tx) =>
      tx.syncConflict.findMany({ where: { tenantId }, orderBy: { createdAt: 'desc' }, take: 100 }),
    );
  }

  async resolveConflict(
    tenantId: string,
    actorUserId: string,
    conflictId: string,
    dto: ResolveConflictDto,
  ) {
    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const conflict = await tx.syncConflict.findFirst({ where: { id: conflictId, tenantId } });
      if (!conflict) throw new NotFoundException('Sync conflict not found');
      return tx.syncConflict.update({
        where: { id: conflict.id },
        data: {
          status: dto.status,
          resolutionNotes: dto.resolutionNotes ?? null,
          resolvedBy: actorUserId,
          resolvedAt: new Date(),
        },
      });
    });
  }

  private assertSyncPermission(permissions: string[], entityType: string) {
    if (permissions.includes('*')) return;
    const map: Record<string, string> = {
      PATIENT_CREATE: 'patients.create',
      APPOINTMENT_CREATE: 'appointments.create',
      PAYMENT_RECORD: 'payments.record',
      STOCK_ADJUSTMENT: 'inventory.adjust',
    };
    const required = map[entityType.toUpperCase()];
    if (!required || !permissions.includes(required)) {
      throw new ForbiddenException({
        errorCode: 'INSUFFICIENT_PERMISSIONS',
        message: `Offline sync mutation ${entityType} denied by server RBAC`,
      });
    }
  }

  async push(
    tenantId: string,
    userId: string,
    branchId: string | null,
    permissions: string[],
    dto: SyncPushDto,
  ) {
    const device = await this.prisma.runInTenantContext(tenantId, null, (tx) =>
      tx.device.findFirst({ where: { id: dto.deviceId, tenantId, isActive: true } }),
    );
    if (!device) throw new NotFoundException('Registered device not found in tenant');

    const results: Array<{
      idempotencyKey: string;
      status: 'ACKED' | 'FAILED' | 'FAILED_PERMANENT';
      serverId?: string;
      duplicate?: boolean;
      errorCode?: string;
      error?: string;
      conflictId?: string;
    }> = [];

    for (const item of dto.items) {
      const existingIdem = await this.prisma.idempotencyKey.findUnique({
        where: { key: `${tenantId}:${item.idempotencyKey}` },
      });
      if (existingIdem) {
        results.push({
          idempotencyKey: item.idempotencyKey,
          status: 'ACKED',
          duplicate: true,
          serverId: (existingIdem.response as any)?.id,
        });
        continue;
      }

      try {
        this.assertSyncPermission(permissions, item.entityType);

        // Finalized medical records cannot be overwritten via offline sync
        if (item.entityType === 'MEDICAL_RECORD_UPDATE') {
          throw new ConflictException({
            errorCode: 'FINALIZED_RECORD_IMMUTABLE',
            message:
              'Offline overwrite of medical records is prohibited; use online amendment workflow.',
          });
        }

        let res: any;
        switch (item.entityType.toUpperCase()) {
          case 'PATIENT_CREATE':
            res = await this.patientsService.createPatient(
              tenantId,
              userId,
              branchId,
              item.payload as any,
            );
            break;
          case 'APPOINTMENT_CREATE':
            res = await this.appointmentsService.createAppointment(
              tenantId,
              userId,
              item.payload as any,
            );
            break;
          case 'PAYMENT_RECORD':
            res = await this.billingService.recordPayment(
              tenantId,
              userId,
              String(item.payload.invoiceId),
              { ...(item.payload as any), idempotencyKey: item.idempotencyKey },
            );
            res = res.payment ?? res;
            break;
          case 'STOCK_ADJUSTMENT':
            res = await this.inventoryService.adjustStock(tenantId, userId, item.payload as any);
            break;
          default:
            throw new BadRequestException({
              errorCode: 'VALIDATION_ERROR',
              message: `Unsupported sync entityType: ${item.entityType}`,
            });
        }

        await this.prisma.idempotencyKey.create({
          data: {
            key: `${tenantId}:${item.idempotencyKey}`,
            response: { id: res?.id ?? item.entityId },
          },
        });

        results.push({
          idempotencyKey: item.idempotencyKey,
          status: 'ACKED',
          serverId: res?.id ?? item.entityId,
        });
      } catch (err: any) {
        const resp = err?.getResponse?.() ?? err?.response;
        const errorCode =
          typeof resp === 'object' && resp?.errorCode
            ? String(resp.errorCode)
            : err instanceof ConflictException || err instanceof BadRequestException
              ? 'VALIDATION_ERROR'
              : 'TRANSIENT_ERROR';
        const message =
          typeof resp === 'object' && resp?.message
            ? Array.isArray(resp.message)
              ? resp.message.join(', ')
              : String(resp.message)
            : String(err?.message ?? 'Sync failed');

        const isPermanent =
          PERMANENT_CODES.has(errorCode) ||
          err instanceof ConflictException ||
          err instanceof BadRequestException ||
          err instanceof ForbiddenException;

        let conflictId: string | undefined;
        if (isPermanent) {
          const conflict = await this.prisma.runInTenantContext(tenantId, null, (tx) =>
            tx.syncConflict.create({
              data: {
                tenantId,
                deviceId: dto.deviceId,
                idempotencyKey: item.idempotencyKey,
                entityType: item.entityType,
                entityId: item.entityId,
                errorCode,
                errorMessage: message,
                payloadJson: item.payload as any,
              },
            }),
          );
          conflictId = conflict.id;
        }

        results.push({
          idempotencyKey: item.idempotencyKey,
          status: isPermanent ? 'FAILED_PERMANENT' : 'FAILED',
          errorCode,
          error: message,
          conflictId,
        });
      }
    }

    await this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      await tx.device.update({
        where: { id: dto.deviceId },
        data: { lastSyncAt: new Date() },
      });
      await tx.syncLog.create({
        data: {
          tenantId,
          deviceId: dto.deviceId,
          direction: 'PUSH',
          itemCount: dto.items.length,
          status: results.every((r) => r.status === 'ACKED') ? 'SUCCESS' : 'PARTIAL',
        },
      });
    });

    return { results };
  }

  async pull(tenantId: string, cursor?: string) {
    const since = cursor ? new Date(cursor) : new Date(0);
    const prevMs = Number.isNaN(since.getTime()) ? 0 : since.getTime();
    const filterDate = new Date(prevMs);

    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const [patients, doctors, services, appointments, inventoryItems, tombstones] =
        await Promise.all([
          tx.patient.findMany({
            where: { tenantId, updatedAt: { gt: filterDate } },
            take: 500,
          }),
          tx.doctorProfile.findMany({
            where: { tenantId, updatedAt: { gt: filterDate } },
            include: { user: { select: { fullName: true, fullNameAr: true } } },
            take: 200,
          }),
          tx.medicalService.findMany({
            where: { tenantId, updatedAt: { gt: filterDate } },
            take: 500,
          }),
          tx.appointment.findMany({
            where: { tenantId, updatedAt: { gt: filterDate } },
            take: 500,
          }),
          tx.inventoryItem.findMany({
            where: { tenantId, updatedAt: { gt: filterDate } },
            take: 500,
          }),
          tx.deletedKey.findMany({
            where: { tenantId, deletedAt: { gt: filterDate } },
            take: 500,
          }),
        ]);

      let maxMs = prevMs;
      for (const list of [patients, doctors, services, appointments, inventoryItems]) {
        for (const row of list) {
          if (row.updatedAt.getTime() > maxMs) maxMs = row.updatedAt.getTime();
        }
      }
      for (const t of tombstones) {
        if (t.deletedAt.getTime() > maxMs) maxMs = t.deletedAt.getTime();
      }

      return {
        cursor: new Date(maxMs).toISOString(),
        deltas: {
          patients,
          doctors,
          services,
          appointments,
          inventoryItems,
          tombstones,
        },
      };
    });
  }
}
