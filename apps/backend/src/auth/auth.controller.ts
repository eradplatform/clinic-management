import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthService } from './auth.service';
import { CurrentUser, AuthenticatedUser } from './decorators/current-user.decorator';
import { RequirePermissions } from './decorators/require-permissions.decorator';
import {
  ChangePasswordDto,
  EradExchangeDto,
  ForgotPasswordDto,
  GoogleLoginDto,
  GoogleRegisterDto,
  LoginDto,
  PinLoginDto,
  RefreshTokenDto,
  ResetPasswordDto,
  SwitchContextDto,
} from './dto/login.dto';
import { EradExchangeService } from './erad-exchange.service';
import { GoogleAuthService } from './google-auth.service';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { PermissionsGuard } from './guards/permissions.guard';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly googleAuthService: GoogleAuthService,
    private readonly eradExchangeService: EradExchangeService,
  ) {}

  private extractMeta(req: any) {
    const forwarded = req.headers?.['x-forwarded-for'];
    const ipAddress =
      (typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : null) ||
      req.ip ||
      req.socket?.remoteAddress ||
      'unknown';
    return {
      ipAddress,
      userAgent: req.headers?.['user-agent'],
    };
  }

  @Post('login')
  @ApiOperation({ summary: 'Authenticate with username/email and password' })
  login(@Body() dto: LoginDto, @Req() req: any) {
    return this.authService.login(dto, this.extractMeta(req));
  }

  @Post('pin-login')
  @ApiOperation({ summary: 'Quick clinic station PIN login' })
  pinLogin(@Body() dto: PinLoginDto, @Req() req: any) {
    return this.authService.pinLogin(dto, this.extractMeta(req));
  }

  @Post('google')
  @ApiOperation({ summary: 'Authenticate with Google ID token' })
  googleLogin(@Body() dto: GoogleLoginDto, @Req() req: any) {
    return this.googleAuthService.loginWithGoogle(dto, this.extractMeta(req));
  }

  @Post('google/register')
  @ApiOperation({ summary: 'Register new clinic tenant using Google ID token' })
  googleRegister(@Body() dto: GoogleRegisterDto, @Req() req: any) {
    return this.googleAuthService.registerWithGoogle(dto, this.extractMeta(req));
  }

  @Post('erad-exchange')
  @ApiOperation({ summary: 'Exchange ERAD Ed25519 gateway assertion for Clinic session' })
  eradExchange(@Body() dto: EradExchangeDto, @Req() req: any) {
    return this.eradExchangeService.exchange(dto, this.extractMeta(req));
  }

  @Post('erad-entitlements/sync')
  @ApiOperation({ summary: 'Sync ERAD subscription entitlement snapshot' })
  eradSync(@Body() dto: EradExchangeDto) {
    return this.eradExchangeService.syncEntitlements(dto);
  }

  @Post('refresh')
  @ApiOperation({ summary: 'Rotate refresh token and issue new access/refresh pair' })
  refresh(@Body() dto: RefreshTokenDto, @Req() req: any) {
    return this.authService.refresh(dto, this.extractMeta(req));
  }

  @Post('logout')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Revoke current active session' })
  logout(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.logout(user.userId, user.sessionId);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get authenticated profile, roles, permissions, and memberships' })
  me(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.getMe(user);
  }

  @Post('switch-context')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Switch active clinic branch context' })
  switchContext(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: SwitchContextDto,
    @Req() req: any,
  ) {
    return this.authService.switchContext(user.userId, user.sessionId, dto, this.extractMeta(req));
  }

  @Post('change-password')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Change authenticated user password' })
  changePassword(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ChangePasswordDto,
    @Req() req: any,
  ) {
    return this.authService.changePassword(user.userId, user.sessionId, dto, this.extractMeta(req));
  }

  @Post('forgot-password')
  @ApiOperation({ summary: 'Generate password reset token' })
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.authService.forgotPassword(dto);
  }

  @Post('reset-password')
  @ApiOperation({ summary: 'Consume single-use password reset token' })
  resetPassword(@Body() dto: ResetPasswordDto, @Req() req: any) {
    return this.authService.resetPassword(dto, this.extractMeta(req));
  }

  @Get('login-activity')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions('users.view')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List tenant login activity logs' })
  loginActivity(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.listLoginActivity(user.tenantId);
  }
}
