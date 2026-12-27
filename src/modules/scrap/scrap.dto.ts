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

export class CreateRemnantDto {
  @ApiProperty({ example: 'صاج مجلفن' })
  @IsString() @IsNotEmpty() @MaxLength(120) material!: string;

  @ApiProperty({ example: 2 })
  @IsNumber() @Min(0.01) thickness!: number;

  @ApiProperty({ example: 120, description: 'الطول بالسنتيمتر' })
  @IsNumber() @Min(0) lengthCm!: number;

  @ApiProperty({ example: 50, description: 'العرض بالسنتيمتر' })
  @IsNumber() @Min(0) widthCm!: number;

  @ApiProperty({ example: 9.4, description: 'الوزن التقريبي بالكيلو' })
  @IsNumber() @Min(0) weightKg!: number;

  @ApiProperty({ example: 'رف الفضلات أ-1' })
  @IsString() @IsNotEmpty() @MaxLength(160) shelf!: string;

  @ApiProperty({ example: 'طلبية #1024 (النور)' })
  @IsString() @IsNotEmpty() @MaxLength(300) source!: string;
}

export class UpdateRemnantDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @IsNotEmpty() @MaxLength(120) material?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0.01) thickness?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) lengthCm?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) widthCm?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) weightKg?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @IsNotEmpty() @MaxLength(160) shelf?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @IsNotEmpty() @MaxLength(300) source?: string;
}

export class ReserveRemnantDto {
  @ApiProperty({ example: 'طلبية #1031' })
  @IsString() @IsNotEmpty() @MaxLength(300) reservedFor!: string;
}

export class CreateScrapLogDto {
  @ApiProperty({ example: 'خردة صاج 2 مم' })
  @IsString() @IsNotEmpty() @MaxLength(200) type!: string;

  @ApiProperty({ example: 'خطأ في قص الرسمة' })
  @IsString() @IsNotEmpty() @MaxLength(300) reason!: string;

  @ApiProperty({ example: 14 })
  @IsNumber() @Min(0) weightKg!: number;

  @ApiProperty({ example: '2026-12-22' })
  @Matches(DATE_RE) date!: string;

  @ApiProperty({ example: 'طلبية النور' })
  @IsString() @IsNotEmpty() @MaxLength(300) source!: string;
}

export class UpdateScrapLogDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @IsNotEmpty() @MaxLength(200) type?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @IsNotEmpty() @MaxLength(300) reason?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) weightKg?: number;
  @ApiPropertyOptional() @IsOptional() @Matches(DATE_RE) date?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @IsNotEmpty() @MaxLength(300) source?: string;
}

export class CreateScrapSaleDto {
  @ApiProperty({ example: 'خردة حديد / صاج' })
  @IsString() @IsNotEmpty() @MaxLength(200) type!: string;

  @ApiProperty({ example: 35 })
  @IsNumber() @Min(0) weightKg!: number;

  @ApiProperty({ example: 'الحاج رجب' })
  @IsString() @IsNotEmpty() @MaxLength(200) trader!: string;

  @ApiProperty({ example: 1400 })
  @IsNumber() @Min(0) amount!: number;

  @ApiProperty({ example: '2026-12-21' })
  @Matches(DATE_RE) date!: string;
}

export class UpdateScrapSaleDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @IsNotEmpty() @MaxLength(200) type?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) weightKg?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @IsNotEmpty() @MaxLength(200) trader?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) amount?: number;
  @ApiPropertyOptional() @IsOptional() @Matches(DATE_RE) date?: string;
}
