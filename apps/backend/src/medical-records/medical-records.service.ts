import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AppointmentStatus, ConsultationStatus, QueueStatus } from '@prisma/client';
import { dec, divDec, mulDec, roundMoney } from '../common/decimal.util';
import { PrismaService } from '../prisma/prisma.service';
import {
  AmendMedicalRecordDto,
  CreateConsultationDto,
  RecordVitalSignsDto,
  UpdateDraftMedicalRecordDto,
} from './dto/medical-records.dto';

@Injectable()
export class MedicalRecordsService {
  constructor(private readonly prisma: PrismaService) {}

  listConsultations(tenantId: string, patientId?: string, doctorId?: string) {
    return this.prisma.runInTenantContext(tenantId, null, (tx) =>
      tx.consultation.findMany({
        where: {
          tenantId,
          ...(patientId ? { patientId } : {}),
          ...(doctorId ? { doctorId } : {}),
        },
        include: {
          patient: { select: { id: true, patientNumber: true, fullName: true, fullNameAr: true } },
          doctor: { include: { user: { select: { fullName: true, fullNameAr: true } } } },
          medicalRecord: { include: { diagnoses: true, amendments: true } },
          vitalSigns: { orderBy: { recordedAt: 'desc' } },
          prescriptions: { include: { items: true } },
        },
        orderBy: { startedAt: 'desc' },
        take: 100,
      }),
    );
  }

  async getMedicalRecord(tenantId: string, medicalRecordId: string) {
    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const record = await tx.medicalRecord.findFirst({
        where: { id: medicalRecordId, tenantId },
        include: {
          consultation: {
            include: {
              patient: true,
              doctor: { include: { user: { select: { fullName: true, fullNameAr: true } } } },
              vitalSigns: { orderBy: { recordedAt: 'desc' } },
              prescriptions: { include: { items: true } },
              attachments: true,
            },
          },
          diagnoses: true,
          amendments: { orderBy: { createdAt: 'desc' } },
        },
      });
      if (!record) throw new NotFoundException('Medical record not found');
      return record;
    });
  }

  async createConsultation(tenantId: string, actorUserId: string, dto: CreateConsultationDto) {
    return this.prisma.runInTenantContext(tenantId, dto.branchId, async (tx) => {
      const [patient, doctor] = await Promise.all([
        tx.patient.findFirst({ where: { id: dto.patientId, tenantId, deletedAt: null } }),
        tx.doctorProfile.findFirst({ where: { id: dto.doctorId, tenantId, isActive: true } }),
      ]);
      if (!patient) throw new NotFoundException('Patient not found');
      if (!doctor) throw new NotFoundException('Doctor not found');

      if (dto.appointmentId) {
        const existingForAppt = await tx.consultation.findUnique({
          where: { appointmentId: dto.appointmentId },
        });
        if (existingForAppt) {
          throw new ConflictException('Consultation already exists for this appointment');
        }
        await tx.appointment.updateMany({
          where: { id: dto.appointmentId, tenantId },
          data: { status: AppointmentStatus.IN_CONSULTATION },
        });
        await tx.queueEntry.updateMany({
          where: { appointmentId: dto.appointmentId, tenantId },
          data: { status: QueueStatus.IN_CONSULTATION, startedAt: new Date() },
        });
      }

      const consultation = await tx.consultation.create({
        data: {
          tenantId,
          branchId: dto.branchId,
          appointmentId: dto.appointmentId ?? null,
          patientId: patient.id,
          doctorId: doctor.id,
          roomId: dto.roomId ?? doctor.defaultRoomId ?? null,
          status: ConsultationStatus.DRAFT,
        },
      });

      const medicalRecord = await tx.medicalRecord.create({
        data: {
          tenantId,
          consultationId: consultation.id,
          patientId: patient.id,
          doctorId: doctor.id,
          chiefComplaint: dto.chiefComplaint,
          symptoms: dto.symptoms ?? null,
          historyOfPresentIllness: dto.historyOfPresentIllness ?? null,
          medicalHistory: dto.medicalHistory ?? null,
          examination: dto.examination ?? null,
          assessment: dto.assessment ?? null,
          treatmentPlan: dto.treatmentPlan ?? null,
          clinicalNotes: dto.clinicalNotes ?? null,
          followUpInstructions: dto.followUpInstructions ?? null,
          followUpDate: dto.followUpDate ? new Date(dto.followUpDate) : null,
          isFinalized: false,
        },
      });

      if (dto.diagnoses && dto.diagnoses.length > 0) {
        await tx.diagnosis.createMany({
          data: dto.diagnoses.map((d) => ({
            tenantId,
            medicalRecordId: medicalRecord.id,
            icdCode: d.icdCode ?? null,
            description: d.description,
            descriptionAr: d.descriptionAr ?? null,
            isPrimary: d.isPrimary ?? false,
            notes: d.notes ?? null,
          })),
        });
      }

      await tx.auditLog.create({
        data: {
          tenantId,
          branchId: dto.branchId,
          userId: actorUserId,
          action: 'CONSULTATION_CREATED',
          entityType: 'MEDICAL_RECORD',
          entityId: medicalRecord.id,
          newValues: { consultationId: consultation.id, patientId: patient.id },
        },
      });

      return tx.consultation.findUnique({
        where: { id: consultation.id },
        include: { medicalRecord: { include: { diagnoses: true } } },
      });
    });
  }

  async updateDraft(
    tenantId: string,
    actorUserId: string,
    medicalRecordId: string,
    dto: UpdateDraftMedicalRecordDto,
  ) {
    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const record = await tx.medicalRecord.findFirst({ where: { id: medicalRecordId, tenantId } });
      if (!record) throw new NotFoundException('Medical record not found');

      if (record.isFinalized) {
        throw new ConflictException({
          errorCode: 'FINALIZED_RECORD_IMMUTABLE',
          message: 'Finalized medical records cannot be overwritten. Use the amendment workflow.',
        });
      }

      const updated = await tx.medicalRecord.update({
        where: { id: record.id },
        data: {
          ...(dto.chiefComplaint !== undefined ? { chiefComplaint: dto.chiefComplaint } : {}),
          ...(dto.symptoms !== undefined ? { symptoms: dto.symptoms } : {}),
          ...(dto.historyOfPresentIllness !== undefined
            ? { historyOfPresentIllness: dto.historyOfPresentIllness }
            : {}),
          ...(dto.medicalHistory !== undefined ? { medicalHistory: dto.medicalHistory } : {}),
          ...(dto.examination !== undefined ? { examination: dto.examination } : {}),
          ...(dto.assessment !== undefined ? { assessment: dto.assessment } : {}),
          ...(dto.treatmentPlan !== undefined ? { treatmentPlan: dto.treatmentPlan } : {}),
          ...(dto.clinicalNotes !== undefined ? { clinicalNotes: dto.clinicalNotes } : {}),
          ...(dto.followUpInstructions !== undefined
            ? { followUpInstructions: dto.followUpInstructions }
            : {}),
          ...(dto.followUpDate !== undefined
            ? { followUpDate: dto.followUpDate ? new Date(dto.followUpDate) : null }
            : {}),
        },
      });

      if (dto.diagnoses) {
        await tx.diagnosis.deleteMany({ where: { tenantId, medicalRecordId: record.id } });
        if (dto.diagnoses.length > 0) {
          await tx.diagnosis.createMany({
            data: dto.diagnoses.map((d) => ({
              tenantId,
              medicalRecordId: record.id,
              icdCode: d.icdCode ?? null,
              description: d.description,
              descriptionAr: d.descriptionAr ?? null,
              isPrimary: d.isPrimary ?? false,
              notes: d.notes ?? null,
            })),
          });
        }
      }

      await tx.auditLog.create({
        data: {
          tenantId,
          userId: actorUserId,
          action: 'MEDICAL_RECORD_DRAFT_UPDATED',
          entityType: 'MEDICAL_RECORD',
          entityId: record.id,
        },
      });

      return tx.medicalRecord.findUnique({
        where: { id: updated.id },
        include: { diagnoses: true },
      });
    });
  }

  async finalizeRecord(tenantId: string, actorUserId: string, medicalRecordId: string) {
    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const record = await tx.medicalRecord.findFirst({
        where: { id: medicalRecordId, tenantId },
        include: { consultation: true },
      });
      if (!record) throw new NotFoundException('Medical record not found');
      if (record.isFinalized) {
        throw new BadRequestException('Medical record is already finalized');
      }

      const now = new Date();
      const updated = await tx.medicalRecord.update({
        where: { id: record.id },
        data: { isFinalized: true },
      });

      await tx.consultation.update({
        where: { id: record.consultationId },
        data: { status: ConsultationStatus.FINALIZED, finalizedAt: now, finalizedBy: actorUserId },
      });

      if (record.consultation.appointmentId) {
        await tx.appointment.updateMany({
          where: { id: record.consultation.appointmentId, tenantId },
          data: { status: AppointmentStatus.COMPLETED },
        });
        await tx.queueEntry.updateMany({
          where: { appointmentId: record.consultation.appointmentId, tenantId },
          data: { status: QueueStatus.COMPLETED, completedAt: now },
        });
      }

      await tx.auditLog.create({
        data: {
          tenantId,
          branchId: record.consultation.branchId,
          userId: actorUserId,
          action: 'MEDICAL_RECORD_FINALIZED',
          entityType: 'MEDICAL_RECORD',
          entityId: record.id,
        },
      });

      return updated;
    });
  }

  async amendRecord(
    tenantId: string,
    actorUserId: string,
    medicalRecordId: string,
    dto: AmendMedicalRecordDto,
  ) {
    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const existing = await tx.medicalRecord.findFirst({
        where: { id: medicalRecordId, tenantId },
        include: { diagnoses: true, consultation: true },
      });
      if (!existing) throw new NotFoundException('Medical record not found');
      if (!existing.isFinalized) {
        throw new BadRequestException(
          'Only finalized medical records require amendments; edit the draft directly.',
        );
      }

      const previousSnapshot = {
        version: existing.version,
        chiefComplaint: existing.chiefComplaint,
        symptoms: existing.symptoms,
        historyOfPresentIllness: existing.historyOfPresentIllness,
        medicalHistory: existing.medicalHistory,
        examination: existing.examination,
        assessment: existing.assessment,
        treatmentPlan: existing.treatmentPlan,
        clinicalNotes: existing.clinicalNotes,
        followUpInstructions: existing.followUpInstructions,
        followUpDate: existing.followUpDate?.toISOString() ?? null,
        diagnoses: existing.diagnoses,
      };

      const updated = await tx.medicalRecord.update({
        where: { id: existing.id },
        data: {
          ...(dto.chiefComplaint !== undefined ? { chiefComplaint: dto.chiefComplaint } : {}),
          ...(dto.symptoms !== undefined ? { symptoms: dto.symptoms } : {}),
          ...(dto.historyOfPresentIllness !== undefined
            ? { historyOfPresentIllness: dto.historyOfPresentIllness }
            : {}),
          ...(dto.medicalHistory !== undefined ? { medicalHistory: dto.medicalHistory } : {}),
          ...(dto.examination !== undefined ? { examination: dto.examination } : {}),
          ...(dto.assessment !== undefined ? { assessment: dto.assessment } : {}),
          ...(dto.treatmentPlan !== undefined ? { treatmentPlan: dto.treatmentPlan } : {}),
          ...(dto.clinicalNotes !== undefined ? { clinicalNotes: dto.clinicalNotes } : {}),
          ...(dto.followUpInstructions !== undefined
            ? { followUpInstructions: dto.followUpInstructions }
            : {}),
          ...(dto.followUpDate !== undefined
            ? { followUpDate: dto.followUpDate ? new Date(dto.followUpDate) : null }
            : {}),
          version: { increment: 1 },
        },
      });

      if (dto.diagnoses) {
        await tx.diagnosis.deleteMany({ where: { tenantId, medicalRecordId: existing.id } });
        if (dto.diagnoses.length > 0) {
          await tx.diagnosis.createMany({
            data: dto.diagnoses.map((d) => ({
              tenantId,
              medicalRecordId: existing.id,
              icdCode: d.icdCode ?? null,
              description: d.description,
              descriptionAr: d.descriptionAr ?? null,
              isPrimary: d.isPrimary ?? false,
              notes: d.notes ?? null,
            })),
          });
        }
      }

      const newDiagnoses = await tx.diagnosis.findMany({
        where: { tenantId, medicalRecordId: existing.id },
      });

      const newSnapshot = {
        version: updated.version,
        chiefComplaint: updated.chiefComplaint,
        symptoms: updated.symptoms,
        historyOfPresentIllness: updated.historyOfPresentIllness,
        medicalHistory: updated.medicalHistory,
        examination: updated.examination,
        assessment: updated.assessment,
        treatmentPlan: updated.treatmentPlan,
        clinicalNotes: updated.clinicalNotes,
        followUpInstructions: updated.followUpInstructions,
        followUpDate: updated.followUpDate?.toISOString() ?? null,
        diagnoses: newDiagnoses,
      };

      const amendment = await tx.medicalRecordAmendment.create({
        data: {
          tenantId,
          medicalRecordId: existing.id,
          amendedBy: actorUserId,
          reason: dto.reason,
          previousSnapshotJson: previousSnapshot as any,
          newSnapshotJson: newSnapshot as any,
        },
      });

      await tx.consultation.update({
        where: { id: existing.consultationId },
        data: { status: ConsultationStatus.AMENDED },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          branchId: existing.consultation.branchId,
          userId: actorUserId,
          action: 'MEDICAL_RECORD_AMENDED',
          entityType: 'MEDICAL_RECORD',
          entityId: existing.id,
          newValues: { amendmentId: amendment.id, reason: dto.reason, version: updated.version },
        },
      });

      return { record: updated, diagnoses: newDiagnoses, amendment };
    });
  }

  async recordVitals(
    tenantId: string,
    actorUserId: string,
    consultationId: string,
    dto: RecordVitalSignsDto,
  ) {
    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const consultation = await tx.consultation.findFirst({
        where: { id: consultationId, tenantId },
      });
      if (!consultation) throw new NotFoundException('Consultation not found');

      let bmi: any = null;
      if (dto.weightKg && dto.heightCm) {
        const hMeters = divDec(dto.heightCm, 100);
        if (hMeters.gt(0)) {
          bmi = roundMoney(divDec(dto.weightKg, mulDec(hMeters, hMeters)), 2);
        }
      }

      const vitals = await tx.vitalSigns.create({
        data: {
          tenantId,
          consultationId: consultation.id,
          patientId: consultation.patientId,
          recordedBy: actorUserId,
          temperatureC: dto.temperatureC ? dec(dto.temperatureC) : null,
          bloodPressureSystolic: dto.bloodPressureSystolic ?? null,
          bloodPressureDiastolic: dto.bloodPressureDiastolic ?? null,
          heartRate: dto.heartRate ?? null,
          respiratoryRate: dto.respiratoryRate ?? null,
          spo2: dto.spo2 ?? null,
          weightKg: dto.weightKg ? dec(dto.weightKg) : null,
          heightCm: dto.heightCm ? dec(dto.heightCm) : null,
          bmi,
          bloodGlucose: dto.bloodGlucose ? dec(dto.bloodGlucose) : null,
          notes: dto.notes ?? null,
        },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          branchId: consultation.branchId,
          userId: actorUserId,
          action: 'VITAL_SIGNS_RECORDED',
          entityType: 'VITAL_SIGNS',
          entityId: vitals.id,
        },
      });
      return vitals;
    });
  }
}
