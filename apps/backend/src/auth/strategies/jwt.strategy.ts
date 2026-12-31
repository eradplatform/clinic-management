import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { AccountStatus } from '@prisma/client';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { getJwtSecret } from '../../common/env.validation';
import { PrismaService } from '../../prisma/prisma.service';

export interface JwtPayload {
  sub: string;
  username: string;
  tenantId: string;
  branchId: string | null;
  roleId: string;
  roleCode?: string | null;
  sessionId?: string | null;
  mustChangePassword?: boolean;
  permissions: string[];
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private readonly prisma: PrismaService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: getJwtSecret(),
    });
  }

  async validate(payload: JwtPayload) {
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      include: {
        role: {
          include: {
            permissions: { include: { permission: true } },
          },
        },
      },
    });

    if (!user || !user.isActive || user.status === AccountStatus.SUSPENDED) {
      throw new UnauthorizedException({
        errorCode: 'ACCOUNT_SUSPENDED',
        message: 'Account is inactive or suspended',
      });
    }

    if (user.status === AccountStatus.LOCKED && user.lockedUntil && user.lockedUntil > new Date()) {
      throw new UnauthorizedException({
        errorCode: 'ACCOUNT_LOCKED',
        message: 'Account is temporarily locked',
      });
    }

    if (payload.sessionId) {
      const session = await this.prisma.session.findUnique({
        where: { id: payload.sessionId },
        select: { revokedAt: true, expiresAt: true },
      });
      if (!session || session.revokedAt !== null || session.expiresAt <= new Date()) {
        throw new UnauthorizedException({
          errorCode: 'SESSION_REVOKED',
          message: 'Session has been revoked or expired',
        });
      }
    }

    const livePermissions = user.role.permissions.map((rp) => rp.permission.code);

    return {
      userId: user.id,
      username: user.username,
      tenantId: user.tenantId,
      branchId: payload.branchId ?? user.branchId,
      roleId: user.roleId,
      roleCode: user.role.code ?? user.role.name,
      sessionId: payload.sessionId ?? null,
      mustChangePassword: user.mustChangePassword,
      permissions: livePermissions,
    };
  }
}
