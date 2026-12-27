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

export class CreateMachineDto {
  @ApiProperty({ example: 'ماكينة الليزر الأساسية #1' })
  @IsString() @IsNotEmpty() @MaxLength(160) name!: string;
}

export class UpdateMachineDto {
  @ApiProperty()
  @IsString() @IsNotEmpty() @MaxLength(160) name!: string;
}

export class StartSessionDto {
  @ApiProperty()
  @IsString() @IsNotEmpty() machineId!: string;

  @ApiProperty()
  @IsString() @IsNotEmpty() orderId!: string;
}

export class PauseSessionDto {
  @ApiProperty()
  @IsString() @IsNotEmpty() machineId!: string;

  @ApiProperty({
    example: 'تغيير لوح الصاج',
    description: 'تغيير لوح الصاج | انقطاع الكهرباء | صيانة رأس الليزر | راحة / تبديل وردية | أخرى',
  })
  @IsString() @IsNotEmpty() @MaxLength(160) reason!: string;

  @ApiPropertyOptional()
  @IsOptional() @IsString() @MaxLength(500) note?: string;
}

export class MachineActionDto {
  @ApiProperty()
  @IsString() @IsNotEmpty() machineId!: string;
}

export class ManualSessionDto {
  @ApiProperty()
  @IsString() @IsNotEmpty() machineId!: string;

  @ApiProperty()
  @IsString() @IsNotEmpty() orderId!: string;

  @ApiPropertyOptional({ example: '2026-12-27', description: 'الافتراضي النهاردة' })
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) date?: string;

  @ApiPropertyOptional({ example: '09:00', description: 'وقت البداية HH:MM' })
  @IsOptional() @Matches(/^\d{2}:\d{2}$/) startTime?: string;

  @ApiPropertyOptional({ example: '12:30', description: 'وقت النهاية HH:MM — لازم بعد البداية' })
  @IsOptional() @Matches(/^\d{2}:\d{2}$/) endTime?: string;

  @ApiPropertyOptional({ description: 'بديل عن الوقتين: عدد الدقايق مباشرة' })
  @IsOptional() @IsNumber() @Min(0.01) minutes?: number;
}

export class UpdateSessionDto {
  @ApiProperty({ example: 60, description: 'الدقايق المعدلة' })
  @IsNumber() @Min(0.01) minutes!: number;
}
