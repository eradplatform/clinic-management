import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ExpenseStatus, PaymentMethod } from '@prisma/client';
import {
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
} from 'class-validator';

export class CreateExpenseCategoryDto {
  @ApiProperty({ example: 'Diagnostic Consumables' })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiPropertyOptional({ example: 'مستهلكات التشخيص' })
  @IsOptional()
  @IsString()
  nameAr?: string;
}

export class CreateExpenseDto {
  @ApiProperty()
  @IsUUID()
  branchId: string;

  @ApiProperty()
  @IsUUID()
  categoryId: string;

  @ApiProperty({ example: 'Monthly Lab Reagent Supply' })
  @IsString()
  @IsNotEmpty()
  title: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ example: '1250.00' })
  @IsString()
  @Matches(/^\d+(\.\d{1,4})?$/)
  amount: string;

  @ApiPropertyOptional({ enum: PaymentMethod, default: PaymentMethod.BANK_TRANSFER })
  @IsOptional()
  @IsEnum(PaymentMethod)
  paymentMethod?: PaymentMethod;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  referenceNo?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  expenseDate?: string;
}

export class ApproveExpenseDto {
  @ApiProperty({ enum: [ExpenseStatus.APPROVED, ExpenseStatus.REJECTED] })
  @IsEnum(ExpenseStatus)
  status: ExpenseStatus;
}
