import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export class CreateSupplierInvoiceDto {
  @ApiProperty({ example: 'شركة النيل للصلب' })
  @IsString() @IsNotEmpty() @MaxLength(200) supplierName!: string;

  @ApiProperty({ example: '2026-12-18' })
  @Matches(DATE_RE) invoiceDate!: string;

  @ApiProperty({ example: 'صاج مجلفن (أطنان وألواح 1 مم و2 مم)' })
  @IsString() @IsNotEmpty() @MaxLength(400) material!: string;

  @ApiProperty({ example: 120000, description: 'إجمالي الفاتورة' })
  @IsNumber() @Min(0) total!: number;

  @ApiPropertyOptional({ example: 120000, description: 'المدفوع للمورد' })
  @IsOptional() @IsNumber() @Min(0) paid?: number;

  @ApiPropertyOptional({ example: '2027-01-10', nullable: true, description: 'استحقاق المتبقي (الآجل)' })
  @IsOptional() @Matches(DATE_RE) dueDate?: string | null;
}

export class UpdateSupplierInvoiceDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @IsNotEmpty() @MaxLength(200) supplierName?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(DATE_RE) invoiceDate?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @IsNotEmpty() @MaxLength(400) material?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) total?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) paid?: number;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @Matches(DATE_RE) dueDate?: string | null;
}

export class SupplierPaymentDto {
  @ApiProperty({ example: 10000 })
  @IsNumber() @Min(0.01) amount!: number;

  @ApiPropertyOptional({ example: '2026-12-27' })
  @IsOptional() @Matches(DATE_RE) date?: string;

  @ApiPropertyOptional()
  @IsOptional() @IsString() @MaxLength(300) note?: string;
}
