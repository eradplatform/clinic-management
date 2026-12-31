import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { LabPriority, LabRequestStatus } from '@prisma/client';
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

export class CreateLabTestDto {
  @ApiProperty({ example: 'LAB-CBC' })
  @IsString()
  @IsNotEmpty()
  code: string;

  @ApiProperty({ example: 'Complete Blood Count (CBC)' })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiPropertyOptional({ example: 'تعداد الدم الكامل' })
  @IsOptional()
  @IsString()
  nameAr?: string;

  @ApiPropertyOptional({ example: 'Hematology' })
  @IsOptional()
  @IsString()
  category?: string;

  @ApiPropertyOptional({ example: 'Whole Blood (EDTA)' })
  @IsOptional()
  @IsString()
  sampleType?: string;

  @ApiPropertyOptional({ example: 'WBC 4.5-11.0 x10^9/L' })
  @IsOptional()
  @IsString()
  normalRange?: string;

  @ApiPropertyOptional({ example: 'x10^9/L' })
  @IsOptional()
  @IsString()
  unit?: string;

  @ApiProperty({ example: '120.00' })
  @IsString()
  @Matches(/^\d+(\.\d{1,4})?$/)
  price: string;

  @ApiPropertyOptional({ default: 24 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  turnaroundHours?: number;
}

export class CreateLabRequestDto {
  @ApiProperty()
  @IsUUID()
  branchId: string;

  @ApiProperty()
  @IsUUID()
  patientId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  doctorId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  consultationId?: string;

  @ApiProperty()
  @IsUUID()
  testId: string;

  @ApiPropertyOptional({ enum: LabPriority, default: LabPriority.ROUTINE })
  @IsOptional()
  @IsEnum(LabPriority)
  priority?: LabPriority;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  clinicalNotes?: string;
}

export class EnterLabResultDto {
  @ApiProperty({ example: '7.4' })
  @IsString()
  @IsNotEmpty()
  resultValue: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  unit?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  referenceRange?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isAbnormal?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  interpretation?: string;
}

export class ListLabRequestsQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  patientId?: string;

  @ApiPropertyOptional({ enum: LabRequestStatus })
  @IsOptional()
  @IsEnum(LabRequestStatus)
  status?: LabRequestStatus;
}
