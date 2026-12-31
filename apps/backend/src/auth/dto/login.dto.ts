import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsNotEmpty, IsOptional, IsString, IsUUID, MinLength } from 'class-validator';

export class LoginDto {
  @ApiProperty({ example: 'owner@clinic.local' })
  @IsString()
  @IsNotEmpty()
  username: string;

  @ApiProperty({ example: 'ClinicPass@123' })
  @IsString()
  @MinLength(4)
  password: string;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  rememberMe?: boolean;
}

export class PinLoginDto {
  @ApiProperty({ example: 'nurse01' })
  @IsString()
  @IsNotEmpty()
  username: string;

  @ApiProperty({ example: '1234' })
  @IsString()
  @MinLength(4)
  pin: string;
}

export class RefreshTokenDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  refreshToken: string;
}

export class SwitchContextDto {
  @ApiProperty()
  @IsUUID()
  branchId: string;
}

export class ChangePasswordDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  currentPassword: string;

  @ApiProperty()
  @IsString()
  @MinLength(8)
  newPassword: string;
}

export class ForgotPasswordDto {
  @ApiProperty({ example: 'doctor@clinic.local' })
  @IsString()
  @IsNotEmpty()
  identity: string;
}

export class ResetPasswordDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  token: string;

  @ApiProperty()
  @IsString()
  @MinLength(8)
  newPassword: string;
}

export class GoogleLoginDto {
  @ApiProperty({ description: 'Google ID token (JWT) from the sign-in client' })
  @IsString()
  @IsNotEmpty()
  idToken: string;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  rememberMe?: boolean;
}

export class GoogleRegisterDto {
  @ApiProperty({ description: 'Google ID token (JWT) from the sign-in client' })
  @IsString()
  @IsNotEmpty()
  idToken: string;

  @ApiPropertyOptional({ example: 'Al-Shifa Medical Center' })
  @IsOptional()
  @IsString()
  clinicName?: string;
}

export class EradExchangeDto {
  @ApiProperty({ description: 'Short-lived ERAD EdDSA JWS gateway assertion' })
  @IsString()
  @IsNotEmpty()
  assertion: string;

  @ApiPropertyOptional({ example: 'Al-Shifa Medical Clinic' })
  @IsOptional()
  @IsString()
  clinicName?: string;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  rememberMe?: boolean;
}
