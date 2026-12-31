import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { OperatingMode } from '@prisma/client';
import {
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MinLength,
} from 'class-validator';

export class RegisterTenantDto {
  @ApiProperty({ example: 'al-shifa-clinic' })
  @IsString()
  @IsNotEmpty()
  @Matches(/^[a-z0-9-]+$/, {
    message: 'slug may contain only lowercase letters, numbers, and hyphens',
  })
  slug: string;

  @ApiProperty({ example: 'Al-Shifa Medical Center' })
  @IsString()
  @IsNotEmpty()
  tenantName: string;

  @ApiPropertyOptional({ example: 'مركز الشفاء الطبي' })
  @IsOptional()
  @IsString()
  tenantNameAr?: string;

  @ApiPropertyOptional({ example: 'STARTER' })
  @IsOptional()
  @IsString()
  planCode?: string;

  @ApiPropertyOptional({ enum: OperatingMode, default: OperatingMode.CLOUD })
  @IsOptional()
  @IsEnum(OperatingMode)
  operatingMode?: OperatingMode;

  @ApiPropertyOptional({ example: 'SAR' })
  @IsOptional()
  @IsString()
  currency?: string;

  @ApiPropertyOptional({ example: 'Asia/Riyadh' })
  @IsOptional()
  @IsString()
  timezone?: string;

  @ApiPropertyOptional({ example: 'ar' })
  @IsOptional()
  @IsString()
  locale?: string;

  @ApiProperty({ example: 'owner_shifa' })
  @IsString()
  @IsNotEmpty()
  adminUsername: string;

  @ApiProperty({ example: 'owner@alshifa.med' })
  @IsEmail()
  adminEmail: string;

  @ApiProperty({ example: 'Dr. Ahmed Al-Mansoor' })
  @IsString()
  @IsNotEmpty()
  adminFullName: string;

  @ApiPropertyOptional({ example: 'د. أحمد المنصور' })
  @IsOptional()
  @IsString()
  adminFullNameAr?: string;

  @ApiProperty({ example: 'StrongClinic@2026' })
  @IsString()
  @MinLength(8)
  adminPassword: string;
}

export class UpdateSubscriptionDto {
  @ApiProperty({ example: 'GROWTH' })
  @IsString()
  @IsNotEmpty()
  planCode: string;
}

export class UpdateTenantProfileDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  nameAr?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  address?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  taxNumber?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  logoUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  defaultCurrency?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  defaultLocale?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  timezone?: string;
}
