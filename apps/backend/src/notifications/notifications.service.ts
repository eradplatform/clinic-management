import { Injectable, NotFoundException } from '@nestjs/common';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsOptional } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';

export interface MessagingChannelResult {
  channel: 'SMS' | 'EMAIL' | 'WHATSAPP';
  configured: boolean;
  delivered: boolean;
  message: string;
}

export interface ExternalMessagingProvider {
  sendSms(to: string, body: string): Promise<MessagingChannelResult>;
  sendEmail(to: string, subject: string, body: string): Promise<MessagingChannelResult>;
  sendWhatsApp(to: string, body: string): Promise<MessagingChannelResult>;
}

/**
 * Safe unconfigured provider adapter: never claims an external SMS/Email/WhatsApp
 * message was delivered unless a real provider is explicitly configured.
 */
@Injectable()
export class DefaultExternalMessagingProvider implements ExternalMessagingProvider {
  async sendSms(_to: string, _body: string): Promise<MessagingChannelResult> {
    const provider = process.env.SMS_PROVIDER || 'none';
    if (provider === 'none') {
      return {
        channel: 'SMS',
        configured: false,
        delivered: false,
        message: 'SMS provider is not configured (SMS_PROVIDER=none)',
      };
    }
    return {
      channel: 'SMS',
      configured: false,
      delivered: false,
      message: `SMS provider "${provider}" requires integration adapter credentials`,
    };
  }

  async sendEmail(_to: string, _subject: string, _body: string): Promise<MessagingChannelResult> {
    const provider = process.env.EMAIL_PROVIDER || 'none';
    if (provider === 'none') {
      return {
        channel: 'EMAIL',
        configured: false,
        delivered: false,
        message: 'Email provider is not configured (EMAIL_PROVIDER=none)',
      };
    }
    return {
      channel: 'EMAIL',
      configured: false,
      delivered: false,
      message: `Email provider "${provider}" requires integration adapter credentials`,
    };
  }

  async sendWhatsApp(_to: string, _body: string): Promise<MessagingChannelResult> {
    const provider = process.env.WHATSAPP_PROVIDER || 'none';
    if (provider === 'none') {
      return {
        channel: 'WHATSAPP',
        configured: false,
        delivered: false,
        message: 'WhatsApp provider is not configured (WHATSAPP_PROVIDER=none)',
      };
    }
    return {
      channel: 'WHATSAPP',
      configured: false,
      delivered: false,
      message: `WhatsApp provider "${provider}" requires integration adapter credentials`,
    };
  }
}

export class UpdateNotificationPreferencesDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  inAppEnabled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  appointmentReminders?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  paymentReminders?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  queueAlerts?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  smsEnabled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  emailEnabled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  whatsappEnabled?: boolean;
}

@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly messagingProvider: DefaultExternalMessagingProvider,
  ) {}

  listNotifications(tenantId: string, userId: string) {
    return this.prisma.runInTenantContext(tenantId, null, (tx) =>
      tx.notification.findMany({
        where: { tenantId, OR: [{ userId }, { userId: null }] },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
    );
  }

  markRead(tenantId: string, userId: string, id: string) {
    return this.prisma.runInTenantContext(tenantId, null, (tx) =>
      tx.notification.updateMany({
        where: { id, tenantId, OR: [{ userId }, { userId: null }] },
        data: { isRead: true },
      }),
    );
  }

  markAllRead(tenantId: string, userId: string) {
    return this.prisma.runInTenantContext(tenantId, null, (tx) =>
      tx.notification.updateMany({
        where: { tenantId, isRead: false, OR: [{ userId }, { userId: null }] },
        data: { isRead: true },
      }),
    );
  }

  getPreferences(tenantId: string, userId: string) {
    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const existing = await tx.notificationPreference.findUnique({
        where: { tenantId_userId: { tenantId, userId } },
      });
      if (existing) return existing;
      return tx.notificationPreference.create({ data: { tenantId, userId } });
    });
  }

  updatePreferences(tenantId: string, userId: string, dto: UpdateNotificationPreferencesDto) {
    return this.prisma.runInTenantContext(tenantId, null, (tx) =>
      tx.notificationPreference.upsert({
        where: { tenantId_userId: { tenantId, userId } },
        update: dto,
        create: { tenantId, userId, ...dto },
      }),
    );
  }

  async sendAppointmentReminder(tenantId: string, actorUserId: string, appointmentId: string) {
    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const appt = await tx.appointment.findFirst({
        where: { id: appointmentId, tenantId },
        include: { patient: true },
      });
      if (!appt) throw new NotFoundException('Appointment not found');

      const inApp = await tx.notification.create({
        data: {
          tenantId,
          userId: actorUserId,
          title: `Appointment Reminder: ${appt.appointmentNumber}`,
          titleAr: `تذكير بالموعد: ${appt.appointmentNumber}`,
          body: `Reminder prepared for ${appt.patient.fullName} at ${appt.scheduledAt.toISOString()}`,
          bodyAr: `تم إعداد تذكير للمريض ${appt.patient.fullNameAr || appt.patient.fullName}`,
          type: 'APPOINTMENT_REMINDER',
          entityType: 'APPOINTMENT',
          entityId: appt.id,
        },
      });

      const externalResults = await Promise.all([
        this.messagingProvider.sendSms(appt.patient.phone, `Reminder: ${appt.appointmentNumber}`),
        this.messagingProvider.sendWhatsApp(
          appt.patient.phone,
          `Reminder: ${appt.appointmentNumber}`,
        ),
      ]);

      return { inAppNotification: inApp, externalChannels: externalResults };
    });
  }
}
