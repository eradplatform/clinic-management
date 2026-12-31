import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { InventoryItemType, StockMovementType } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  ValidateNested,
} from 'class-validator';

export class CreateSupplierDto {
  @ApiProperty({ example: 'SUP-001' })
  @IsString()
  @IsNotEmpty()
  code: string;

  @ApiProperty({ example: 'Al-Hayat Pharma Supply' })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiPropertyOptional({ example: 'مؤسسة الحياة للإمداد الدوائي' })
  @IsOptional()
  @IsString()
  nameAr?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  address?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  taxNumber?: string;
}

export class CreateInventoryItemDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @ApiProperty()
  @IsUUID()
  unitId: string;

  @ApiProperty({ example: 'MED-AMOX-500' })
  @IsString()
  @IsNotEmpty()
  sku: string;

  @ApiProperty({ example: 'Amoxicillin 500mg Capsules' })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiPropertyOptional({ example: 'أموكسيسيلين ٥٠٠ ملغ' })
  @IsOptional()
  @IsString()
  nameAr?: string;

  @ApiPropertyOptional({ enum: InventoryItemType, default: InventoryItemType.MEDICINE })
  @IsOptional()
  @IsEnum(InventoryItemType)
  itemType?: InventoryItemType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  genericName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  manufacturer?: string;

  @ApiPropertyOptional({ example: '12.50' })
  @IsOptional()
  @IsString()
  @Matches(/^\d+(\.\d{1,4})?$/)
  costPrice?: string;

  @ApiPropertyOptional({ example: '20.00' })
  @IsOptional()
  @IsString()
  @Matches(/^\d+(\.\d{1,4})?$/)
  sellingPrice?: string;

  @ApiPropertyOptional({ example: '10' })
  @IsOptional()
  @IsString()
  @Matches(/^\d+(\.\d{1,4})?$/)
  reorderLevel?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  trackBatches?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  trackExpiry?: boolean;
}

export class StockAdjustmentDto {
  @ApiProperty()
  @IsUUID()
  branchId: string;

  @ApiProperty()
  @IsUUID()
  itemId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  supplierId?: string;

  @ApiProperty({ enum: StockMovementType })
  @IsEnum(StockMovementType)
  type: StockMovementType;

  @ApiProperty({ example: '50' })
  @IsString()
  @Matches(/^\d+(\.\d{1,4})?$/)
  quantity: string;

  @ApiPropertyOptional({ example: '12.50' })
  @IsOptional()
  @IsString()
  @Matches(/^\d+(\.\d{1,4})?$/)
  unitCost?: string;

  @ApiPropertyOptional({ example: 'BATCH-2026-A' })
  @IsOptional()
  @IsString()
  batchNumber?: string;

  @ApiPropertyOptional({ example: '2028-06-30T00:00:00.000Z' })
  @IsOptional()
  @IsDateString()
  expiryDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class TransferItemDto {
  @ApiProperty()
  @IsUUID()
  itemId: string;

  @ApiProperty({ example: '10' })
  @IsString()
  @Matches(/^\d+(\.\d{1,4})?$/)
  quantity: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  batchNumber?: string;
}

export class CreateStockTransferDto {
  @ApiProperty()
  @IsUUID()
  fromBranchId: string;

  @ApiProperty()
  @IsUUID()
  toBranchId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiProperty({ type: [TransferItemDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TransferItemDto)
  items: TransferItemDto[];
}
