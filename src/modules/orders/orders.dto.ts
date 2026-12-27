import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { MaterialSource } from '@prisma/client';
import {
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export class CreateOrderDto {
  @ApiProperty({ example: 'شركة النور للمقاولات' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  clientName!: string;

  @ApiPropertyOptional({ example: 'قص صاج 2 مم - 450 قطعة' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  details?: string;

  @ApiProperty({ example: '2026-12-20' })
  @Matches(DATE_RE, { message: 'orderDate لازم تبقى YYYY-MM-DD' })
  orderDate!: string;

  @ApiProperty({ enum: MaterialSource, description: 'factory = خامة المصنع، client = العميل جايب الخامة' })
  @IsEnum(MaterialSource)
  source!: MaterialSource;

  @ApiPropertyOptional({ description: 'تكلفة الخامة (مصدر المصنع)' })
  @IsOptional() @IsNumber() @Min(0) materialCost?: number;

  @ApiPropertyOptional({ description: 'تكلفة التشغيل (مصدر المصنع)' })
  @IsOptional() @IsNumber() @Min(0) operationCost?: number;

  @ApiPropertyOptional({ description: 'الخامة (مصدر العميل)' })
  @IsOptional() @IsString() @MaxLength(120) material?: string;

  @ApiPropertyOptional()
  @IsOptional() @IsNumber() @Min(0) thickness?: number;

  @ApiPropertyOptional({ description: 'سعر دقيقة الماكينة (مصدر العميل)' })
  @IsOptional() @IsNumber() @Min(0) minutePrice?: number;

  @ApiPropertyOptional({ description: 'الدقايق المتوقعة (مصدر العميل)' })
  @IsOptional() @IsNumber() @Min(0) minutes?: number;

  @ApiPropertyOptional({ description: 'السعر المحسوب — لو ما اتبعتش بيتحسب من التكاليف/الدقايق' })
  @IsOptional() @IsNumber() @Min(0) computedTotal?: number;

  @ApiPropertyOptional({ description: 'السعر النهائي المتفق عليه — أو ابعت الخصم والسيرفر يشتق التالت' })
  @IsOptional() @IsNumber() @Min(0) finalTotal?: number;

  @ApiPropertyOptional({ description: 'الخصم بالجنيه (سالب يعني زيادة عن المحسوب)' })
  @IsOptional() @IsNumber() discountAmount?: number;

  @ApiPropertyOptional({ description: 'نسبة الخصم %' })
  @IsOptional() @IsNumber() discountPercent?: number;

  @ApiPropertyOptional({ description: 'المدفوع مقدمًا' })
  @IsOptional() @IsNumber() @Min(0) paid?: number;

  @ApiPropertyOptional({ example: '2026-12-27', nullable: true })
  @IsOptional() @Matches(DATE_RE, { message: 'dueDate لازم تبقى YYYY-MM-DD' }) dueDate?: string | null;
}

export class UpdateOrderDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @IsNotEmpty() @MaxLength(200) clientName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) details?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(DATE_RE) orderDate?: string;
  @ApiPropertyOptional({ enum: MaterialSource }) @IsOptional() @IsEnum(MaterialSource) source?: MaterialSource;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) materialCost?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) operationCost?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) material?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) thickness?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) minutePrice?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) minutes?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) computedTotal?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) finalTotal?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() discountAmount?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() discountPercent?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) paid?: number;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @Matches(DATE_RE) dueDate?: string | null;
}

export class OrderPaymentDto {
  @ApiProperty({ example: 2000 })
  @IsNumber()
  @Min(0.01)
  amount!: number;

  @ApiPropertyOptional({ example: '2026-12-27' })
  @IsOptional()
  @Matches(DATE_RE)
  date?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}
