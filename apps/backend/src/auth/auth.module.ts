import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { getJwtSecret } from '../common/env.validation';
import { TenantsModule } from '../tenants/tenants.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { EradExchangeService } from './erad-exchange.service';
import { GoogleAuthService } from './google-auth.service';
import { EradEntitlementGuard } from './guards/erad-entitlement.guard';
import { PermissionsGuard } from './guards/permissions.guard';
import { TenantBranchGuard } from './guards/tenant-branch.guard';
import { JwtStrategy } from './strategies/jwt.strategy';

@Global()
@Module({
  imports: [
    PassportModule,
    TenantsModule,
    JwtModule.register({
      secret: getJwtSecret(),
      signOptions: { expiresIn: process.env.JWT_EXPIRES_IN || '15m' },
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    GoogleAuthService,
    EradExchangeService,
    JwtStrategy,
    PermissionsGuard,
    TenantBranchGuard,
    EradEntitlementGuard,
  ],
  exports: [AuthService, JwtModule, PermissionsGuard, TenantBranchGuard, EradEntitlementGuard],
})
export class AuthModule {}
