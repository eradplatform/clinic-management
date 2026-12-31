import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { LabRequestStatus } from '@prisma/client';
import { dec } from '../common/decimal.util';
import { resolveTenantUploadPath, saveValidatedUpload } from '../common/upload.util';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreateLabRequestDto,
  CreateLabTestDto,
  EnterLabResultDto,
  ListLabRequestsQueryDto,
} from './dto/laboratory.dto';

@Injectable()
export class LaboratoryService {
  constructor(private readonly prisma: PrismaService) {}

  listCatalog(tenantId: string) {
    return this.prisma.runInTenantContext(tenantId, null, (tx) =>
      tx.labTestCatalog.findMany({ where: { tenantId, isActive: true }, orderBy: { name: 'asc' } }),
    );
  }

  async createTest(tenantId: string, dto: CreateLabTestDto) {
    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const dup = await tx.labTestCatalog.findUnique({
        where: { tenantId_code: { tenantId, code: dto.code } },
      });
      if (dup) throw new ConflictException('Lab test code already exists');
      return tx.labTestCatalog.create({
        data: {
          tenantId,
          code: dto.code,
          name: dto.name,
          nameAr: dto.nameAr ?? dto.name,
          category: dto.category ?? null,
          sampleType: dto.sampleType ?? null,
          normalRange: dto.normalRange ?? null,
          unit: dto.unit ?? null,
          price: dec(dto.price),
          turnaroundHours: dto.turnaroundHours ?? 24,
        },
      });
    });
  }

  listRequests(tenantId: string, query: ListLabRequestsQueryDto) {
    return this.prisma.runInTenantContext(tenantId, null, (tx) =>
      tx.laboratoryRequest.findMany({
        where: {
          tenantId,
          ...(query.branchId ? { branchId: query.branchId } : {}),
          ...(query.patientId ? { patientId: query.patientId } : {}),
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
          test: true,
          result: true,
          branch: { select: { id: true, name: true, nameAr: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 200,
      }),
    );
  }

  async createRequest(tenantId: string, actorUserId: string, dto: CreateLabRequestDto) {
    return this.prisma.runInTenantContext(tenantId, dto.branchId, async (tx) => {
      const [patient, test] = await Promise.all([
        tx.patient.findFirst({ where: { id: dto.patientId, tenantId, deletedAt: null } }),
        tx.labTestCatalog.findFirst({ where: { id: dto.testId, tenantId, isActive: true } }),
      ]);
      if (!patient) throw new NotFoundException('Patient not found');
      if (!test) throw new NotFoundException('Lab test not found');

      const count = await tx.laboratoryRequest.count({ where: { tenantId } });
      const requestNumber = `LAB-${String(count + 1).padStart(6, '0')}`;

      const req = await tx.laboratoryRequest.create({
        data: {
          tenantId,
          branchId: dto.branchId,
          patientId: dto.patientId,
          doctorId: dto.doctorId ?? null,
          consultationId: dto.consultationId ?? null,
          testId: dto.testId,
          requestNumber,
          priority: dto.priority ?? 'ROUTINE',
          status: LabRequestStatus.REQUESTED,
          clinicalNotes: dto.clinicalNotes ?? null,
          requestedBy: actorUserId,
        },
        include: {
          test: true,
          patient: { select: { id: true, fullName: true, fullNameAr: true, patientNumber: true } },
        },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          branchId: dto.branchId,
          userId: actorUserId,
          action: 'LAB_REQUEST_CREATED',
          entityType: 'LABORATORY_REQUEST',
          entityId: req.id,
          newValues: { requestNumber, testCode: test.code },
        },
      });
      return req;
    });
  }

  async collectSample(tenantId: string, actorUserId: string, requestId: string) {
    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const req = await tx.laboratoryRequest.findFirst({ where: { id: requestId, tenantId } });
      if (!req) throw new NotFoundException('Lab request not found');
      if (req.status !== LabRequestStatus.REQUESTED) {
        throw new BadRequestException('Sample already collected or request closed');
      }
      return tx.laboratoryRequest.update({
        where: { id: req.id },
        data: {
          status: LabRequestStatus.SAMPLE_COLLECTED,
          sampleCollectedAt: new Date(),
          sampleCollectedBy: actorUserId,
        },
      });
    });
  }

  async enterResult(
    tenantId: string,
    actorUserId: string,
    requestId: string,
    dto: EnterLabResultDto,
  ) {
    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const req = await tx.laboratoryRequest.findFirst({
        where: { id: requestId, tenantId },
        include: { test: true },
      });
      if (!req) throw new NotFoundException('Lab request not found');
      if (req.status === LabRequestStatus.CANCELLED || req.status === LabRequestStatus.APPROVED) {
        throw new ConflictException('Cannot modify results of approved or cancelled lab requests');
      }

      const result = await tx.laboratoryResult.upsert({
        where: { requestId: req.id },
        update: {
          resultValue: dto.resultValue,
          unit: dto.unit ?? req.test.unit ?? null,
          referenceRange: dto.referenceRange ?? req.test.normalRange ?? null,
          isAbnormal: dto.isAbnormal ?? false,
          interpretation: dto.interpretation ?? null,
          enteredBy: actorUserId,
          enteredAt: new Date(),
        },
        create: {
          tenantId,
          requestId: req.id,
          resultValue: dto.resultValue,
          unit: dto.unit ?? req.test.unit ?? null,
          referenceRange: dto.referenceRange ?? req.test.normalRange ?? null,
          isAbnormal: dto.isAbnormal ?? false,
          interpretation: dto.interpretation ?? null,
          enteredBy: actorUserId,
        },
      });

      await tx.laboratoryRequest.update({
        where: { id: req.id },
        data: { status: LabRequestStatus.RESULT_ENTERED },
      });

      return result;
    });
  }

  async reviewResult(tenantId: string, actorUserId: string, requestId: string) {
    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const req = await tx.laboratoryRequest.findFirst({
        where: { id: requestId, tenantId },
        include: { result: true },
      });
      if (!req || !req.result) throw new NotFoundException('Lab result not found');

      await tx.laboratoryResult.update({
        where: { id: req.result.id },
        data: { reviewedBy: actorUserId, reviewedAt: new Date() },
      });
      return tx.laboratoryRequest.update({
        where: { id: req.id },
        data: { status: LabRequestStatus.REVIEWED },
        include: { result: true },
      });
    });
  }

  async approveResult(tenantId: string, actorUserId: string, requestId: string) {
    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const req = await tx.laboratoryRequest.findFirst({
        where: { id: requestId, tenantId },
        include: { result: true, test: true },
      });
      if (!req || !req.result) throw new NotFoundException('Lab result not found');

      await tx.laboratoryResult.update({
        where: { id: req.result.id },
        data: { approvedBy: actorUserId, approvedAt: new Date() },
      });

      const updated = await tx.laboratoryRequest.update({
        where: { id: req.id },
        data: { status: LabRequestStatus.APPROVED },
        include: { result: true },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          branchId: req.branchId,
          userId: actorUserId,
          action: 'LAB_RESULT_APPROVED',
          entityType: 'LABORATORY_REQUEST',
          entityId: req.id,
          newValues: { requestNumber: req.requestNumber, test: req.test.name },
        },
      });
      return updated;
    });
  }

  async uploadResultAttachment(
    tenantId: string,
    requestId: string,
    file: { originalname: string; mimetype: string; size: number; buffer: Buffer },
  ) {
    const saved = saveValidatedUpload(tenantId, 'laboratory', file);
    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const result = await tx.laboratoryResult.findFirst({ where: { requestId, tenantId } });
      if (!result) throw new NotFoundException('Enter lab result before attaching file');
      return tx.laboratoryResult.update({
        where: { id: result.id },
        data: { attachmentPath: saved.storedFileName },
      });
    });
  }

  async getResultAttachmentPath(tenantId: string, requestId: string) {
    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const result = await tx.laboratoryResult.findFirst({ where: { requestId, tenantId } });
      if (!result || !result.attachmentPath) throw new NotFoundException('Attachment not found');
      return resolveTenantUploadPath(tenantId, 'laboratory', result.attachmentPath);
    });
  }
}
