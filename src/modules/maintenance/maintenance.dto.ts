import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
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

export class CreateMaintenancePartDto {
  @ApiProperty({ example: 'عدسة ليزر 2 بوصة (Focus Lens)' })
  @IsString() @IsNotEmpty() @MaxLength(240) name!: string;

  @ApiProperty({ example: '2026-11-05' })
  @Matches(DATE_RE) installDate!: string;

  @ApiPropertyOptional({ nullable: true, description: 'العمر الافتراضي بساعات التشغيل — null لصيانة دورية مستمرة' })
  @IsOptional() @IsNumber() @Min(0) lifeHours?: number | null;

  @ApiPropertyOptional({ example: 142 })
  @IsOptional() @IsNumber() @Min(0) consumedHours?: number;

  @ApiProperty({ example: 'أحمد جابر الصاوي' })
  @IsString() @IsNotEmpty() @MaxLength(160) technician!: string;

  @ApiPropertyOptional({ example: 'تنظيف دوري يومي' })
  @IsOptional() @IsString() @MaxLength(500) note?: string;
}

export class UpdateMaintenancePartDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @IsNotEmpty() @MaxLength(240) name?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(DATE_RE) installDate?: string;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsNumber() @Min(0) lifeHours?: number | null;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) consumedHours?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @IsNotEmpty() @MaxLength(160) technician?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) note?: string;
}

export class CreateScheduleItemDto {
  @ApiProperty({ example: 'تنظيف العدسات والمرايا' })
  @IsString() @IsNotEmpty() @MaxLength(240) name!: string;

  @ApiProperty({ example: 'يومي', description: 'كل قد إيه — نص حر' })
  @IsString() @IsNotEmpty() @MaxLength(120) frequency!: string;

  @ApiPropertyOptional({ example: 85 })
  @IsOptional() @IsNumber() @Min(0) @Max(100) progressPercent?: number;

  @ApiProperty({ example: 12, description: 'ساعات التشغيل بين كل مرة والتانية' })
  @IsNumber() @Min(0.01) intervalHours!: number;

  @ApiPropertyOptional({ description: 'المتبقي — لو ما اتبعتش بيتحسب من النسبة' })
  @IsOptional() @IsNumber() @Min(0) hoursRemaining?: number;
}

export class UpdateScheduleItemDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @IsNotEmpty() @MaxLength(240) name?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @IsNotEmpty() @MaxLength(120) frequency?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) @Max(100) progressPercent?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0.01) intervalHours?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) hoursRemaining?: number;
}

export class CreateMaintenanceLogDto {
  @ApiProperty({ example: 'تنظيف العدسات والمرايا وفحص محاذاة الشعاع' })
  @IsString() @IsNotEmpty() @MaxLength(500) description!: string;

  @ApiPropertyOptional({ example: '2026-12-15', description: 'الافتراضي النهاردة' })
  @IsOptional() @Matches(DATE_RE) date?: string;

  @ApiPropertyOptional({ description: 'الافتراضي اسم المستخدم الحالي' })
  @IsOptional() @IsString() @MaxLength(160) technician?: string;

  @ApiPropertyOptional()
  @IsOptional() @IsString() @MaxLength(500) note?: string;
}

export class UpdateMaintenanceLogDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @IsNotEmpty() @MaxLength(500) description?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(DATE_RE) date?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(160) technician?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) note?: string;
}
