import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import PDFDocument = require('pdfkit');
import { dec } from '../common/decimal.util';
import { PrismaService } from '../prisma/prisma.service';
import { CreatePrescriptionDto } from './dto/prescriptions.dto';

@Injectable()
export class PrescriptionsService {
  constructor(private readonly prisma: PrismaService) {}

  listPrescriptions(
    tenantId: string,
    patientId?: string,
    doctorId?: string,
    consultationId?: string,
  ) {
    return this.prisma.runInTenantContext(tenantId, null, (tx) =>
      tx.prescription.findMany({
        where: {
          tenantId,
          ...(patientId ? { patientId } : {}),
          ...(doctorId ? { doctorId } : {}),
          ...(consultationId ? { consultationId } : {}),
        },
        include: {
          patient: {
            select: {
              id: true,
              patientNumber: true,
              fullName: true,
              fullNameAr: true,
              dateOfBirth: true,
              gender: true,
            },
          },
          doctor: { include: { user: { select: { fullName: true, fullNameAr: true } } } },
          branch: { select: { id: true, name: true, nameAr: true, phone: true, address: true } },
          items: true,
        },
        orderBy: { prescribedAt: 'desc' },
        take: 100,
      }),
    );
  }

  async getPrescription(tenantId: string, id: string) {
    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const rx = await tx.prescription.findFirst({
        where: { id, tenantId },
        include: {
          tenant: true,
          branch: true,
          patient: true,
          doctor: {
            include: { user: { select: { fullName: true, fullNameAr: true, phone: true } } },
          },
          consultation: { include: { medicalRecord: { include: { diagnoses: true } } } },
          items: {
            include: {
              inventoryItem: { select: { id: true, name: true, nameAr: true, sku: true } },
            },
          },
        },
      });
      if (!rx) throw new NotFoundException('Prescription not found');
      return rx;
    });
  }

  async createPrescription(tenantId: string, actorUserId: string, dto: CreatePrescriptionDto) {
    if (!dto.items || dto.items.length === 0) {
      throw new BadRequestException('Prescription must contain at least one medication item');
    }

    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const consultation = await tx.consultation.findFirst({
        where: { id: dto.consultationId, tenantId },
      });
      if (!consultation) throw new NotFoundException('Consultation not found');

      const count = await tx.prescription.count({ where: { tenantId } });
      const prescriptionNumber = `RX-${String(count + 1).padStart(6, '0')}`;

      const rx = await tx.prescription.create({
        data: {
          tenantId,
          branchId: consultation.branchId,
          consultationId: consultation.id,
          patientId: consultation.patientId,
          doctorId: consultation.doctorId,
          prescriptionNumber,
          notes: dto.notes ?? null,
          language: dto.language ?? 'bilingual',
          items: {
            create: dto.items.map((item) => ({
              tenantId,
              inventoryItemId: item.inventoryItemId ?? null,
              medicationName: item.medicationName,
              medicationNameAr: item.medicationNameAr ?? null,
              dosage: item.dosage,
              frequency: item.frequency,
              duration: item.duration,
              route: item.route ?? null,
              quantity: dec(item.quantity ?? '1'),
              instructions: item.instructions ?? null,
              instructionsAr: item.instructionsAr ?? null,
            })),
          },
        },
        include: {
          items: true,
          patient: { select: { id: true, patientNumber: true, fullName: true, fullNameAr: true } },
          doctor: { include: { user: { select: { fullName: true, fullNameAr: true } } } },
        },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          branchId: consultation.branchId,
          userId: actorUserId,
          action: 'PRESCRIPTION_CREATED',
          entityType: 'PRESCRIPTION',
          entityId: rx.id,
          newValues: { prescriptionNumber, itemCount: dto.items.length },
        },
      });

      return rx;
    });
  }

  async getPrintTemplate(
    tenantId: string,
    id: string,
    lang: 'en' | 'ar' | 'bilingual' = 'bilingual',
  ) {
    const rx = await this.getPrescription(tenantId, id);
    return {
      templateLanguage: lang,
      direction: lang === 'ar' ? 'rtl' : 'ltr',
      organization: {
        name: rx.tenant.name,
        nameAr: rx.tenant.nameAr,
        phone: rx.tenant.phone,
        address: rx.tenant.address,
        logoUrl: rx.tenant.logoUrl,
      },
      branch: {
        name: rx.branch.name,
        nameAr: rx.branch.nameAr,
        phone: rx.branch.phone,
        address: rx.branch.address,
      },
      prescription: {
        id: rx.id,
        prescriptionNumber: rx.prescriptionNumber,
        prescribedAt: rx.prescribedAt,
        notes: rx.notes,
      },
      doctor: {
        fullName: rx.doctor.user.fullName,
        fullNameAr: rx.doctor.user.fullNameAr,
        specialization: rx.doctor.specialization,
        specializationAr: rx.doctor.specializationAr,
        licenseNumber: rx.doctor.licenseNumber,
      },
      patient: {
        patientNumber: rx.patient.patientNumber,
        fullName: rx.patient.fullName,
        fullNameAr: rx.patient.fullNameAr,
        gender: rx.patient.gender,
        dateOfBirth: rx.patient.dateOfBirth,
        phone: rx.patient.phone,
        allergies: rx.patient.allergies,
      },
      diagnoses: rx.consultation.medicalRecord?.diagnoses ?? [],
      items: rx.items.map((item, idx) => ({
        lineNo: idx + 1,
        medicationName:
          lang === 'ar' ? item.medicationNameAr || item.medicationName : item.medicationName,
        medicationNameEn: item.medicationName,
        medicationNameAr: item.medicationNameAr,
        dosage: item.dosage,
        frequency: item.frequency,
        duration: item.duration,
        route: item.route,
        quantity: item.quantity.toString(),
        instructions: lang === 'ar' ? item.instructionsAr || item.instructions : item.instructions,
      })),
    };
  }

  async generatePdfBuffer(
    tenantId: string,
    id: string,
  ): Promise<{ fileName: string; buffer: Buffer }> {
    const tpl = await this.getPrintTemplate(tenantId, id, 'en');
    const doc = new PDFDocument({ size: 'A4', margin: 40 });
    const chunks: Buffer[] = [];

    return new Promise((resolve, reject) => {
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () =>
        resolve({
          fileName: `${tpl.prescription.prescriptionNumber}.pdf`,
          buffer: Buffer.concat(chunks),
        }),
      );
      doc.on('error', reject);

      doc.fontSize(18).text(tpl.organization.name, { align: 'left' });
      doc.fontSize(10).text(`${tpl.branch.name} | ${tpl.branch.phone ?? ''}`);
      doc.moveDown(0.5);
      doc.moveTo(40, doc.y).lineTo(555, doc.y).stroke();
      doc.moveDown(0.8);

      doc.fontSize(14).text(`Medical Prescription: ${tpl.prescription.prescriptionNumber}`);
      doc
        .fontSize(10)
        .text(`Date: ${new Date(tpl.prescription.prescribedAt).toISOString().slice(0, 10)}`);
      doc.text(
        `Doctor: ${tpl.doctor.fullName} (${tpl.doctor.specialization}) - Lic: ${tpl.doctor.licenseNumber}`,
      );
      doc.text(
        `Patient: ${tpl.patient.fullName} (${tpl.patient.patientNumber}) | Phone: ${tpl.patient.phone}`,
      );
      if (tpl.patient.allergies) {
        doc.text(`Allergies: ${tpl.patient.allergies}`);
      }
      doc.moveDown(1);

      doc.fontSize(12).text('Rx Medications:');
      doc.moveDown(0.4);
      for (const item of tpl.items) {
        doc
          .fontSize(10)
          .text(
            `${item.lineNo}. ${item.medicationNameEn} — ${item.dosage} | ${item.frequency} | ${item.duration}${item.route ? ` (${item.route})` : ''} | Qty: ${item.quantity}`,
          );
        if (item.instructions) {
          doc.fontSize(9).text(`   Instructions: ${item.instructions}`);
        }
        doc.moveDown(0.3);
      }

      if (tpl.prescription.notes) {
        doc.moveDown(0.6);
        doc.fontSize(10).text(`Notes: ${tpl.prescription.notes}`);
      }

      doc.end();
    });
  }
}
