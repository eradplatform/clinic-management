import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { getJwtSecret } from '../../common/env.validation';
import { PrismaService } from '../../prisma/prisma.service';
import { ENTITLEMENTS_KEY } from '../decorators/require-entitlement.decorator';

const READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function resolveClinicFeatureKey(
  method: string,
  path: string,
): {
  featureKey: string | null;
  mode: 'read' | 'write';
} {
  const cleanPath = path.split('?')[0].toLowerCase();
  const isRead = READ_METHODS.has(method.toUpperCase());
  const isExport = cleanPath.includes('/export');
  const mode: 'read' | 'write' = isRead || isExport ? 'read' : 'write';

  if (cleanPath.includes('/reports')) {
    return { featureKey: 'advancedReports', mode };
  }
  if (cleanPath.includes('/laboratory')) {
    return { featureKey: 'laboratory', mode };
  }
  if (cleanPath.includes('/inventory') || cleanPath.includes('/suppliers')) {
    return { featureKey: 'inventory', mode };
  }
  if (cleanPath.includes('/medical-records') || cleanPath.includes('/consultations')) {
    return { featureKey: 'emr', mode };
  }
  if (cleanPath.includes('/prescriptions')) {
    return { featureKey: 'prescriptions', mode };
  }

  return { featureKey: null, mode };
}

@Injectable()
export class EradEntitlementGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest();
    const path = String(req.originalUrl ?? req.url ?? '')
      .split('?')[0]
      .toLowerCase();

    if (
      path.includes('/auth/') ||
      path.endsWith('/health') ||
      path.endsWith('/plans') ||
      path.endsWith('/tenants/register')
    ) {
      return true;
    }

    let tenantId: string | undefined = req.user?.tenantId;
    if (!tenantId) {
      const authHeader = req.headers?.authorization as string | undefined;
      if (authHeader?.startsWith('Bearer ')) {
        try {
          const payload = this.jwtService.verify(authHeader.slice(7), {
            secret: getJwtSecret(),
          }) as { tenantId?: string };
          tenantId = payload?.tenantId;
        } catch {
          return true;
        }
      }
    }

    if (!tenantId) return true;

    const headerTenantId = req.headers?.['x-tenant-id'];
    if (headerTenantId && headerTenantId !== tenantId) {
      throw new ForbiddenException({
        errorCode: 'TENANT_ISOLATION_VIOLATION',
        message: 'Cross-tenant access denied',
      });
    }

    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: {
        eradCustomerId: true,
        eradStatus: true,
        eradReadOnly: true,
        eradExpiresAt: true,
        eradEntitlements: true,
        eradSyncedAt: true,
      },
    });

    if (!tenant?.eradCustomerId) return true;

    if (tenant.eradStatus === 'suspended' || tenant.eradStatus === 'cancelled') {
      throw new HttpException(
        {
          errorCode: 'SUBSCRIPTION_SUSPENDED',
          message: 'ERAD subscription is suspended or cancelled.',
        },
        HttpStatus.PAYMENT_REQUIRED,
      );
    }

    if (
      String(req.method ?? '').toUpperCase() === 'POST' &&
      path.endsWith('/sync/push') &&
      req.body?.offlineLease
    ) {
      return true;
    }

    const now = new Date();
    const routePolicy = resolveClinicFeatureKey(String(req.method ?? 'GET'), path);

    const requiredFromDecorator =
      this.reflector.getAllAndOverride<string[]>(ENTITLEMENTS_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) ?? [];

    const requiredKeys = new Set<string>(requiredFromDecorator);
    if (routePolicy.featureKey) requiredKeys.add(routePolicy.featureKey);

    if (requiredKeys.size > 0) {
      const ent = (tenant.eradEntitlements ?? {}) as Record<string, unknown>;
      for (const key of requiredKeys) {
        if (ent[key] !== true) {
          throw new ForbiddenException({
            errorCode: 'FEATURE_NOT_ENTITLED',
            message: `ERAD subscription does not enable feature "${key}"`,
          });
        }
      }
    }

    const isExpired =
      tenant.eradReadOnly ||
      tenant.eradStatus === 'expired' ||
      (tenant.eradExpiresAt !== null && tenant.eradExpiresAt.getTime() <= now.getTime());

    if (isExpired && routePolicy.mode === 'write') {
      throw new HttpException(
        {
          errorCode: 'SUBSCRIPTION_EXPIRED_READONLY',
          message: 'Subscription expired: read-only & export mode active until ERAD renewal.',
        },
        HttpStatus.PAYMENT_REQUIRED,
      );
    }

    const maxAgeHours = Number(process.env.ERAD_ENTITLEMENT_MAX_AGE_HOURS ?? 24);
    if (
      Number.isFinite(maxAgeHours) &&
      maxAgeHours > 0 &&
      tenant.eradSyncedAt &&
      routePolicy.mode === 'write' &&
      now.getTime() - tenant.eradSyncedAt.getTime() > maxAgeHours * 3600_000
    ) {
      throw new HttpException(
        {
          errorCode: 'ERAD_SNAPSHOT_STALE',
          message:
            'ERAD entitlement snapshot is stale; refresh authorization before write operations.',
        },
        HttpStatus.PAYMENT_REQUIRED,
      );
    }

    return true;
  }
}
