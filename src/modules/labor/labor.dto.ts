import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { DistributionPeriod } from '@prisma/client';
import {
  IsArray,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export class CreateWorkerDto {
  @ApiProperty({ example: 'أحمد جابر الصاوي' })
  @IsString() @IsNotEmpty() @MaxLength(160) name!: string;

  @ApiProperty({ example: 'فني ماكينة ليزر أساسي' })
  @IsString() @IsNotEmpty() @MaxLength(160) job!: string;

  @ApiProperty({ example: '2024-03-01' })
  @Matches(DATE_RE) startDate!: string;

  @ApiProperty({ example: 3500, description: 'الأجر الأسبوعي — الشهري = الأسبوعي × 4' })
  @IsNumber() @Min(0) weeklyWage!: number;
}

export class UpdateWorkerDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @IsNotEmpty() @MaxLength(160) name?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @IsNotEmpty() @MaxLength(160) job?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(DATE_RE) startDate?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) weeklyWage?: number;
}

export class CreateEvaluationDto {
  @ApiPropertyOptional({ example: '2026-12-15', description: 'الافتراضي النهاردة' })
  @IsOptional() @Matches(DATE_RE) date?: string;

  @ApiProperty({ example: 4, description: 'من 1 لـ 5 نجوم' })
  @IsInt() @Min(1) @Max(5) stars!: number;

  @ApiPropertyOptional({ example: 'ملتزم بالمواعيد' })
  @IsOptional() @IsString() @MaxLength(500) note?: string;
}

export class ArchiveWorkerDto {
  @ApiPropertyOptional({ example: '2026-11-01', description: 'تاريخ المغادرة — الافتراضي النهاردة' })
  @IsOptional() @Matches(DATE_RE) leaveDate?: string;

  @ApiPropertyOptional()
  @IsOptional() @IsString() @MaxLength(500) leaveReason?: string;
}

export class CreatePartnerDto {
  @ApiProperty({ example: 'الحاج محمد عبد العزيز' })
  @IsString() @IsNotEmpty() @MaxLength(160) name!: string;

  @ApiProperty({ example: 40, description: 'نسبة الشريك في الأرباح %' })
  @IsNumber() @Min(0) @Max(100) percent!: number;
}

export class UpdatePartnerDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @IsNotEmpty() @MaxLength(160) name?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) @Max(100) percent?: number;
}

export class CreateDistributionDto {
  @ApiProperty({ description: 'معرف الشريك' })
  @IsString() @IsNotEmpty() partnerId!: string;

  @ApiProperty({ enum: DistributionPeriod })
  @IsEnum(DistributionPeriod) period!: DistributionPeriod;

  @ApiProperty({ example: 50000, description: 'إجمالي مبلغ التوزيعة كلها' })
  @IsNumber() @Min(0) totalAmount!: number;

  @ApiPropertyOptional({ description: 'نصيب الشريك — لو ما اتبعتش بيتحسب من نسبته' })
  @IsOptional() @IsNumber() @Min(0) amount?: number;

  @ApiPropertyOptional({ example: '2026-12-27' })
  @IsOptional() @Matches(DATE_RE) date?: string;
}

export class UpdateRoundDto {
  @ApiPropertyOptional({ enum: DistributionPeriod })
  @IsOptional() @IsEnum(DistributionPeriod) period?: DistributionPeriod;

  @ApiPropertyOptional({ nullable: true, description: 'المبلغ المكتوب يدويًا، أو null للاقتراح المحسوب' })
  @IsOptional() @IsNumber() @Min(0) amount?: number | null;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional() @IsArray() @IsString({ each: true }) paidPartnerIds?: string[];
}
