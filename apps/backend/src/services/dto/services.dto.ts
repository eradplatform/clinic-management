import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { MedicalServiceType } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Min,
} from 'class-validator';

export class CreateServiceCategoryDto {
  @ApiProperty({ example: 'Dental Procedures' })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiPropertyOptional({ example: 'إجراءات الأسنان' })
  @IsOptional()
  @IsString()
  nameAr?: string;
}

export class CreateMedicalServiceDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @ApiProperty({ example: 'SRV-CONS-01' })
  @IsString()
  @IsNotEmpty()
  code: string;

  @ApiProperty({ example: 'Specialist Consultation' })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiPropertyOptional({ example: 'استشارة أخصائي' })
  @IsOptional()
  @IsString()
  nameAr?: string;

  @ApiPropertyOptional({ enum: MedicalServiceType, default: MedicalServiceType.CONSULTATION })
  @IsOptional()
  @IsEnum(MedicalServiceType)
  serviceType?: MedicalServiceType;

  @ApiProperty({ example: '200.00' })
  @IsString()
  @Matches(/^\d+(\.\d{1,4})?$/)
  price: string;

  @ApiPropertyOptional({ example: '15.00' })
  @IsOptional()
  @IsString()
  @Matches(/^\d+(\.\d{1,2})?$/)
  taxRate?: string;

  @ApiPropertyOptional({ example: 30 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(5)
  durationMinutes?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;
}

export class UpdateMedicalServiceDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  nameAr?: string;

  @ApiPropertyOptional({ enum: MedicalServiceType })
  @IsOptional()
  @IsEnum(MedicalServiceType)
  serviceType?: MedicalServiceType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(/^\d+(\.\d{1,4})?$/)
  price?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(/^\d+(\.\d{1,2})?$/)
  taxRate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
