import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  UnauthorizedException,
} from '@nestjs/common';
import { AccountStatus, TenantStatus } from '@prisma/client';
import * as crypto from 'crypto';
import { OAuth2Client } from 'google-auth-library';
import { PrismaService } from '../prisma/prisma.service';
import { TenantsService } from '../tenants/tenants.service';
import { AuthService, RequestMeta } from './auth.service';
import { GoogleLoginDto, GoogleRegisterDto } from './dto/login.dto';

@Injectable()
export class GoogleAuthService {
  private readonly client = new OAuth2Client();

  constructor(
    private readonly prisma: PrismaService,
    private readonly authService: AuthService,
    private readonly tenantsService: TenantsService,
  ) {}

  private getAllowedClientIds(): string[] {
    const raw = process.env.GOOGLE_CLIENT_ID || '';
    return raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }

  private async verifyIdToken(idToken: string) {
    const audiences = this.getAllowedClientIds();
    if (audiences.length === 0) {
      throw new InternalServerErrorException({
        errorCode: 'GOOGLE_AUTH_NOT_CONFIGURED',
        message: 'Google Sign-In is not configured on the server',
      });
    }

    let ticket;
    try {
      ticket = await this.client.verifyIdToken({ idToken, audience: audiences });
    } catch {
      throw new UnauthorizedException({
        errorCode: 'INVALID_GOOGLE_TOKEN',
        message: 'Google ID token verification failed',
      });
    }

    const payload = ticket.getPayload();
    if (!payload?.email || payload.email_verified !== true) {
      throw new UnauthorizedException({
        errorCode: 'GOOGLE_EMAIL_UNVERIFIED',
        message: 'Google account must have a verified email address',
      });
    }

    return {
      email: payload.email.toLowerCase(),
      name: payload.name?.trim() || payload.email.split('@')[0],
    };
  }

  async loginWithGoogle(dto: GoogleLoginDto, meta?: RequestMeta) {
    const profile = await this.verifyIdToken(dto.idToken);
    const user = await this.prisma.user.findFirst({
      where: { email: { equals: profile.email, mode: 'insensitive' } },
      include: {
        tenant: true,
        role: { include: { permissions: { include: { permission: true } } } },
      },
    });

    if (!user) {
      throw new UnauthorizedException({
        errorCode: 'GOOGLE_ACCOUNT_NOT_FOUND',
        message: 'No clinic account exists for this Google email. Please register first.',
      });
    }

    if (!user.isActive || user.status === AccountStatus.SUSPENDED) {
      throw new UnauthorizedException({
        errorCode: 'ACCOUNT_SUSPENDED',
        message: 'Account is suspended',
      });
    }
    if (
      user.tenant &&
      (user.tenant.status === TenantStatus.SUSPENDED ||
        user.tenant.status === TenantStatus.CANCELLED)
    ) {
      throw new UnauthorizedException({
        errorCode: 'TENANT_SUSPENDED',
        message: 'Tenant subscription is suspended',
      });
    }

    return this.authService.issueSessionForUser(user, {
      ipAddress: meta?.ipAddress || 'unknown',
      userAgent: meta?.userAgent,
      rememberMe: dto.rememberMe ?? false,
    });
  }

  async registerWithGoogle(dto: GoogleRegisterDto, meta?: RequestMeta) {
    const profile = await this.verifyIdToken(dto.idToken);
    const existing = await this.prisma.user.findFirst({
      where: { email: { equals: profile.email, mode: 'insensitive' } },
    });
    if (existing) {
      throw new ConflictException({
        errorCode: 'EMAIL_ALREADY_REGISTERED',
        message: 'An account with this email already exists. Please sign in.',
      });
    }

    const clinicName = dto.clinicName?.trim() || `${profile.name} Clinic`;
    const baseSlug = clinicName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 28);
    const slug = `${baseSlug || 'clinic'}-${crypto.randomBytes(3).toString('hex')}`;
    const baseUser = profile.email
      .split('@')[0]
      .replace(/[^a-zA-Z0-9_]/g, '_')
      .slice(0, 24);
    const username = `${baseUser || 'owner'}_${crypto.randomBytes(2).toString('hex')}`;
    const randomPassword = crypto.randomBytes(24).toString('base64url');

    if (!slug) throw new BadRequestException('Invalid clinic name');

    const reg = await this.tenantsService.registerTenant(
      {
        slug,
        tenantName: clinicName,
        adminUsername: username,
        adminEmail: profile.email,
        adminFullName: profile.name,
        adminPassword: randomPassword,
      },
      meta?.ipAddress,
    );

    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: reg.adminUser.id },
      include: {
        tenant: true,
        role: { include: { permissions: { include: { permission: true } } } },
      },
    });

    return this.authService.issueSessionForUser(user, {
      ipAddress: meta?.ipAddress || 'unknown',
      userAgent: meta?.userAgent,
      rememberMe: false,
    });
  }
}
