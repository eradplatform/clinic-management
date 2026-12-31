import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { buildPaginatedResult } from '../common/pagination.dto';
import { resolveTenantUploadPath, saveValidatedUpload } from '../common/upload.util';
import { PrismaService } from '../prisma/prisma.service';
import { TenantsService } from '../tenants/tenants.service';
import { CreatePatientDto, ListPatientsQueryDto, UpdatePatientDto } from './dto/patients.dto';

@Injectable()
export class PatientsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantsService: TenantsService,
  ) {}

  async listPatients(tenantId: string, query: ListPatientsQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 25;
    const skip = (page - 1) * limit;

    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const where: any = {
        tenantId,
        deletedAt: null,
        isActive: true,
        ...(query.branchId ? { branchId: query.branchId } : {}),
        ...(query.gender ? { gender: query.gender } : {}),
        ...(query.bloodGroup ? { bloodGroup: query.bloodGroup } : {}),
        ...(query.search
          ? {
              OR: [
                { fullName: { contains: query.search, mode: 'insensitive' } },
                { fullNameAr: { contains: query.search, mode: 'insensitive' } },
                { patientNumber: { contains: query.search, mode: 'insensitive' } },
                { phone: { contains: query.search, mode: 'insensitive' } },
                { nationalId: { contains: query.search, mode: 'insensitive' } },
              ],
            }
          : {}),
      };

      const [items, total] = await Promise.all([
        tx.patient.findMany({
          where,
          include: { branch: { select: { id: true, name: true, nameAr: true } } },
          orderBy: { createdAt: query.sortOrder === 'asc' ? 'asc' : 'desc' },
          skip,
          take: limit,
        }),
        tx.patient.count({ where }),
      ]);

      return buildPaginatedResult(items, total, page, limit);
    });
  }

  findDuplicates(tenantId: string, phone?: string, nationalId?: string, fullName?: string) {
    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const conditions: any[] = [];
      if (phone?.trim()) conditions.push({ phone: phone.trim() });
      if (nationalId?.trim()) conditions.push({ nationalId: nationalId.trim() });
      if (fullName?.trim()) {
        conditions.push({ fullName: { equals: fullName.trim(), mode: 'insensitive' } });
      }
      if (conditions.length === 0) return [];
      return tx.patient.findMany({
        where: { tenantId, deletedAt: null, OR: conditions },
        select: {
          id: true,
          patientNumber: true,
          fullName: true,
          fullNameAr: true,
          phone: true,
          nationalId: true,
        },
        take: 10,
      });
    });
  }

  async getPatient(tenantId: string, patientId: string) {
    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const patient = await tx.patient.findFirst({
        where: { id: patientId, tenantId, deletedAt: null },
        include: {
          branch: { select: { id: true, name: true, nameAr: true } },
          attachments: { orderBy: { createdAt: 'desc' } },
        },
      });
      if (!patient) throw new NotFoundException('Patient not found');
      return patient;
    });
  }

  async getTimeline(tenantId: string, patientId: string) {
    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const patient = await tx.patient.findFirst({
        where: { id: patientId, tenantId, deletedAt: null },
      });
      if (!patient) throw new NotFoundException('Patient not found');

      const [appointments, consultations, prescriptions, labRequests, invoices] = await Promise.all(
        [
          tx.appointment.findMany({
            where: { tenantId, patientId },
            include: {
              doctor: { include: { user: { select: { fullName: true, fullNameAr: true } } } },
            },
            orderBy: { scheduledAt: 'desc' },
            take: 50,
          }),
          tx.consultation.findMany({
            where: { tenantId, patientId },
            include: {
              medicalRecord: { include: { diagnoses: true } },
              vitalSigns: true,
              doctor: { include: { user: { select: { fullName: true, fullNameAr: true } } } },
            },
            orderBy: { startedAt: 'desc' },
            take: 50,
          }),
          tx.prescription.findMany({
            where: { tenantId, patientId },
            include: { items: true },
            orderBy: { prescribedAt: 'desc' },
            take: 50,
          }),
          tx.laboratoryRequest.findMany({
            where: { tenantId, patientId },
            include: { test: true, result: true },
            orderBy: { createdAt: 'desc' },
            take: 50,
          }),
          tx.invoice.findMany({
            where: { tenantId, patientId },
            include: { payments: true },
            orderBy: { createdAt: 'desc' },
            take: 50,
          }),
        ],
      );

      return { patient, appointments, consultations, prescriptions, labRequests, invoices };
    });
  }

  async createPatient(
    tenantId: string,
    actorUserId: string,
    branchId: string | null,
    dto: CreatePatientDto,
  ) {
    await this.tenantsService.assertQuota(tenantId, 'patients');

    return this.prisma.runInTenantContext(tenantId, branchId, async (tx) => {
      if (!dto.ignoreDuplicate) {
        const dup = await tx.patient.findFirst({
          where: {
            tenantId,
            deletedAt: null,
            OR: [
              { phone: dto.phone.trim() },
              ...(dto.nationalId ? [{ nationalId: dto.nationalId.trim() }] : []),
            ],
          },
          select: { id: true, patientNumber: true, fullName: true, phone: true },
        });
        if (dup) {
          throw new ConflictException({
            errorCode: 'POTENTIAL_DUPLICATE_PATIENT',
            message: `A patient with matching phone or national ID already exists (${dup.patientNumber})`,
            duplicate: dup,
          });
        }
      }

      let patientNumber = dto.patientNumber?.trim();
      if (!patientNumber) {
        const count = await tx.patient.count({ where: { tenantId } });
        patientNumber = `PAT-${String(count + 1).padStart(6, '0')}`;
      }

      const patient = await tx.patient.create({
        data: {
          tenantId,
          branchId: dto.branchId ?? branchId ?? null,
          patientNumber,
          fullName: dto.fullName,
          fullNameAr: dto.fullNameAr ?? dto.fullName,
          gender: dto.gender ?? 'MALE',
          dateOfBirth: dto.dateOfBirth ? new Date(dto.dateOfBirth) : null,
          phone: dto.phone.trim(),
          email: dto.email ?? null,
          address: dto.address ?? null,
          nationalId: dto.nationalId ?? null,
          emergencyContactName: dto.emergencyContactName ?? null,
          emergencyContactPhone: dto.emergencyContactPhone ?? null,
          emergencyContactRelation: dto.emergencyContactRelation ?? null,
          bloodGroup: dto.bloodGroup ?? null,
          allergies: dto.allergies ?? null,
          chronicConditions: dto.chronicConditions ?? null,
          medicalHistory: dto.medicalHistory ?? null,
          currentMedications: dto.currentMedications ?? null,
          insuranceProvider: dto.insuranceProvider ?? null,
          insuranceNumber: dto.insuranceNumber ?? null,
          insuranceExpiry: dto.insuranceExpiry ? new Date(dto.insuranceExpiry) : null,
          notes: dto.notes ?? null,
        },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          branchId: patient.branchId,
          userId: actorUserId,
          action: 'PATIENT_CREATED',
          entityType: 'PATIENT',
          entityId: patient.id,
          newValues: { patientNumber: patient.patientNumber },
        },
      });

      return patient;
    });
  }

  async updatePatient(
    tenantId: string,
    actorUserId: string,
    patientId: string,
    dto: UpdatePatientDto,
  ) {
    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const existing = await tx.patient.findFirst({
        where: { id: patientId, tenantId, deletedAt: null },
      });
      if (!existing) throw new NotFoundException('Patient not found');

      const updated = await tx.patient.update({
        where: { id: existing.id },
        data: {
          ...(dto.branchId !== undefined ? { branchId: dto.branchId } : {}),
          ...(dto.fullName !== undefined ? { fullName: dto.fullName } : {}),
          ...(dto.fullNameAr !== undefined ? { fullNameAr: dto.fullNameAr } : {}),
          ...(dto.gender !== undefined ? { gender: dto.gender } : {}),
          ...(dto.dateOfBirth !== undefined
            ? { dateOfBirth: dto.dateOfBirth ? new Date(dto.dateOfBirth) : null }
            : {}),
          ...(dto.phone !== undefined ? { phone: dto.phone.trim() } : {}),
          ...(dto.email !== undefined ? { email: dto.email } : {}),
          ...(dto.address !== undefined ? { address: dto.address } : {}),
          ...(dto.nationalId !== undefined ? { nationalId: dto.nationalId } : {}),
          ...(dto.emergencyContactName !== undefined
            ? { emergencyContactName: dto.emergencyContactName }
            : {}),
          ...(dto.emergencyContactPhone !== undefined
            ? { emergencyContactPhone: dto.emergencyContactPhone }
            : {}),
          ...(dto.emergencyContactRelation !== undefined
            ? { emergencyContactRelation: dto.emergencyContactRelation }
            : {}),
          ...(dto.bloodGroup !== undefined ? { bloodGroup: dto.bloodGroup } : {}),
          ...(dto.allergies !== undefined ? { allergies: dto.allergies } : {}),
          ...(dto.chronicConditions !== undefined
            ? { chronicConditions: dto.chronicConditions }
            : {}),
          ...(dto.medicalHistory !== undefined ? { medicalHistory: dto.medicalHistory } : {}),
          ...(dto.currentMedications !== undefined
            ? { currentMedications: dto.currentMedications }
            : {}),
          ...(dto.insuranceProvider !== undefined
            ? { insuranceProvider: dto.insuranceProvider }
            : {}),
          ...(dto.insuranceNumber !== undefined ? { insuranceNumber: dto.insuranceNumber } : {}),
          ...(dto.insuranceExpiry !== undefined
            ? { insuranceExpiry: dto.insuranceExpiry ? new Date(dto.insuranceExpiry) : null }
            : {}),
          ...(dto.notes !== undefined ? { notes: dto.notes } : {}),
          version: { increment: 1 },
        },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          branchId: updated.branchId,
          userId: actorUserId,
          action: 'PATIENT_UPDATED',
          entityType: 'PATIENT',
          entityId: updated.id,
        },
      });
      return updated;
    });
  }

  async deletePatient(tenantId: string, actorUserId: string, patientId: string) {
    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const existing = await tx.patient.findFirst({
        where: { id: patientId, tenantId, deletedAt: null },
      });
      if (!existing) throw new NotFoundException('Patient not found');

      await tx.patient.update({
        where: { id: existing.id },
        data: { isActive: false, deletedAt: new Date(), version: { increment: 1 } },
      });

      await tx.deletedKey.upsert({
        where: { tenantId_key: { tenantId, key: `PATIENT:${existing.id}` } },
        update: { deletedAt: new Date(), deletedBy: actorUserId },
        create: {
          tenantId,
          key: `PATIENT:${existing.id}`,
          entityType: 'PATIENT',
          deletedBy: actorUserId,
        },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          userId: actorUserId,
          action: 'PATIENT_ARCHIVED',
          entityType: 'PATIENT',
          entityId: existing.id,
        },
      });
      return { archived: true };
    });
  }

  async uploadAttachment(
    tenantId: string,
    actorUserId: string,
    patientId: string,
    file: { originalname: string; mimetype: string; size: number; buffer: Buffer },
    opts: { category?: string; notes?: string; consultationId?: string },
  ) {
    const saved = saveValidatedUpload(tenantId, 'patients', file);
    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const patient = await tx.patient.findFirst({
        where: { id: patientId, tenantId, deletedAt: null },
      });
      if (!patient) throw new NotFoundException('Patient not found');

      const att = await tx.patientAttachment.create({
        data: {
          tenantId,
          patientId,
          consultationId: opts.consultationId ?? null,
          fileName: saved.originalName,
          storedFileName: saved.storedFileName,
          mimeType: saved.mimeType,
          sizeBytes: saved.sizeBytes,
          category: opts.category ?? 'GENERAL',
          notes: opts.notes ?? null,
          uploadedBy: actorUserId,
        },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          userId: actorUserId,
          action: 'PATIENT_ATTACHMENT_UPLOADED',
          entityType: 'PATIENT_ATTACHMENT',
          entityId: att.id,
          newValues: { fileName: att.fileName, mimeType: att.mimeType, sizeBytes: att.sizeBytes },
        },
      });
      return att;
    });
  }

  async uploadPhoto(
    tenantId: string,
    actorUserId: string,
    patientId: string,
    file: { originalname: string; mimetype: string; size: number; buffer: Buffer },
  ) {
    const saved = saveValidatedUpload(tenantId, 'patient-photos', file);
    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const patient = await tx.patient.findFirst({
        where: { id: patientId, tenantId, deletedAt: null },
      });
      if (!patient) throw new NotFoundException('Patient not found');

      return tx.patient.update({
        where: { id: patient.id },
        data: { photoUrl: `/api/v1/patients/${patient.id}/photo/${saved.storedFileName}` },
      });
    });
  }

  async getAttachmentFile(tenantId: string, patientId: string, attachmentId: string) {
    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const att = await tx.patientAttachment.findFirst({
        where: { id: attachmentId, patientId, tenantId },
      });
      if (!att) throw new NotFoundException('Attachment not found');
      const fullPath = resolveTenantUploadPath(tenantId, 'patients', att.storedFileName);
      return { att, fullPath };
    });
  }
}
