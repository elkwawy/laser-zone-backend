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

export class CreateStockItemDto {
  @ApiProperty({ example: 'صاج مجلفن' })
  @IsString() @IsNotEmpty() @MaxLength(120) material!: string;

  @ApiProperty({ example: 1, description: 'التخن بالملي' })
  @IsNumber() @Min(0.01) thickness!: number;

  @ApiProperty({ example: 20, description: 'عدد الألواح — ممكن كسر' })
  @IsNumber() @Min(0) sheets!: number;

  @ApiProperty({ example: 800, description: 'الوزن التقريبي بالكيلو' })
  @IsNumber() @Min(0) weightKg!: number;

  @ApiPropertyOptional({ example: 10, description: 'الحد الأدنى بالألواح' })
  @IsOptional() @IsNumber() @Min(0) minSheets?: number;
}

export class UpdateStockItemDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @IsNotEmpty() @MaxLength(120) material?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0.01) thickness?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) sheets?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) weightKg?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) minSheets?: number;
}

export class CreateSparePartDto {
  @ApiProperty({ example: 'عدسات ليزر مقاس 2 بوصة' })
  @IsString() @IsNotEmpty() @MaxLength(200) name!: string;

  @ApiProperty({ example: 1 })
  @IsNumber() @Min(0) qty!: number;

  @ApiPropertyOptional({ example: 'قطعة' })
  @IsOptional() @IsString() @MaxLength(40) unit?: string;

  @ApiPropertyOptional({ example: 2 })
  @IsOptional() @IsNumber() @Min(0) minQty?: number;
}

export class UpdateSparePartDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @IsNotEmpty() @MaxLength(200) name?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) qty?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) unit?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) minQty?: number;
}

export class CreateWithdrawalDto {
  @ApiProperty({ description: 'معرف الخامة في المخزون' })
  @IsString() @IsNotEmpty() itemId!: string;

  @ApiProperty({ example: 0.5, description: 'الكمية المسحوبة باللوح — ممكن كسر' })
  @IsNumber() @Min(0.01) qty!: number;

  @ApiPropertyOptional({ example: 'طلبية شركة النور', description: 'لطلبية مين؟ أو شغل داخلي' })
  @IsOptional() @IsString() @MaxLength(300) orderLabel?: string;

  @ApiPropertyOptional({ example: '2026-12-27' })
  @IsOptional() @Matches(DATE_RE) date?: string;
}
