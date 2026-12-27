import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export class CreateCategoryDto {
  @ApiProperty({ example: 'صيانة دورية' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name!: string;
}

export class UpdateCategoryDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name!: string;
}

export class CreateRawExpenseDto {
  @ApiProperty({ example: 'صاج مجلفن' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  material!: string;

  @ApiProperty({ example: 1 })
  @IsNumber()
  @Min(0.01)
  thickness!: number;

  @ApiProperty({ example: 1000 })
  @IsNumber()
  @Min(0)
  weightKg!: number;

  @ApiPropertyOptional({ description: 'عدد الألواح — لو ما اتبعتش بيتحسب من الوزن والتخن' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  sheets?: number;

  @ApiProperty({ example: 40 })
  @IsNumber()
  @Min(0)
  pricePerKg!: number;

  @ApiPropertyOptional({ description: 'الإجمالي — لو ما اتبعتش بيتحسب وزن × سعر الكيلو' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  total?: number;

  @ApiProperty({ example: '2026-12-22' })
  @Matches(DATE_RE, { message: 'date لازم تبقى YYYY-MM-DD' })
  date!: string;
}

export class UpdateRawExpenseDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @IsNotEmpty() @MaxLength(120) material?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0.01) thickness?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) weightKg?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) sheets?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) pricePerKg?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) total?: number;
  @ApiPropertyOptional() @IsOptional() @Matches(DATE_RE, { message: 'date لازم تبقى YYYY-MM-DD' }) date?: string;
}

export const EXPENSE_TYPES = ['عادية', 'دورية أسبوعية', 'دورية شهرية'] as const;

export class CreateOtherExpenseDto {
  @ApiProperty({ example: 'فاتورة كهرباء المصنع' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name!: string;

  @ApiProperty({ example: 'فواتير ومرافق' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  category!: string;

  @ApiPropertyOptional({ enum: EXPENSE_TYPES, default: 'عادية' })
  @IsOptional()
  @IsIn(EXPENSE_TYPES)
  type?: string;

  @ApiProperty({ example: 6800 })
  @IsNumber()
  @Min(0)
  amount!: number;

  @ApiProperty({ example: '2026-12-20' })
  @Matches(DATE_RE, { message: 'date لازم تبقى YYYY-MM-DD' })
  date!: string;
}

export class UpdateOtherExpenseDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @IsNotEmpty() @MaxLength(200) name?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @IsNotEmpty() @MaxLength(120) category?: string;
  @ApiPropertyOptional({ enum: EXPENSE_TYPES }) @IsOptional() @IsIn(EXPENSE_TYPES) type?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) amount?: number;
  @ApiPropertyOptional() @IsOptional() @Matches(DATE_RE, { message: 'date لازم تبقى YYYY-MM-DD' }) date?: string;
}
