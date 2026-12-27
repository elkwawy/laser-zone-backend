import { Body, Controller, Delete, Get, Param, Patch, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Roles } from '../../auth/roles.decorator';
import { AuthedRequest } from '../../auth/auth.types';
import { MaintenanceService } from './maintenance.service';
import {
  CreateMaintenanceLogDto,
  CreateMaintenancePartDto,
  CreateScheduleItemDto,
  UpdateMaintenanceLogDto,
  UpdateMaintenancePartDto,
  UpdateScheduleItemDto,
} from './maintenance.dto';

/** Maintenance has no money in it: partner + technician. Accountant forbidden. */
@ApiTags('maintenance')
@ApiBearerAuth()
@Roles(Role.partner, Role.technician)
@Controller('maintenance')
export class MaintenanceController {
  constructor(private readonly maintenance: MaintenanceService) {}

  @Get()
  @ApiOperation({ summary: 'قطع + جدول دوري + سجل + ساعات التشغيل' })
  overview() {
    return this.maintenance.overview();
  }

  @Get('parts')
  listParts() {
    return this.maintenance.listParts();
  }

  @Post('parts')
  createPart(@Body() dto: CreateMaintenancePartDto) {
    return this.maintenance.createPart(dto);
  }

  @Patch('parts/:id')
  updatePart(@Param('id') id: string, @Body() dto: UpdateMaintenancePartDto) {
    return this.maintenance.updatePart(id, dto);
  }

  @Delete('parts/:id')
  deletePart(@Param('id') id: string) {
    return this.maintenance.deletePart(id);
  }

  @Post('parts/:id/replace')
  @ApiOperation({ summary: 'استبدال قطعة — العداد يرجع صفر وبيتسجل في سجل الصيانة' })
  replacePart(@Param('id') id: string, @Req() req: AuthedRequest) {
    return this.maintenance.replacePart(id, req.user.name);
  }

  @Get('schedule')
  listSchedule() {
    return this.maintenance.listSchedule();
  }

  @Post('schedule')
  createSchedule(@Body() dto: CreateScheduleItemDto) {
    return this.maintenance.createSchedule(dto);
  }

  @Patch('schedule/:id')
  updateSchedule(@Param('id') id: string, @Body() dto: UpdateScheduleItemDto) {
    return this.maintenance.updateSchedule(id, dto);
  }

  @Delete('schedule/:id')
  deleteSchedule(@Param('id') id: string) {
    return this.maintenance.deleteSchedule(id);
  }

  @Post('schedule/:id/done')
  @ApiOperation({ summary: 'تمت الصيانة — النسبة ترجع صفر وبيتسجل في السجل' })
  doneSchedule(@Param('id') id: string, @Req() req: AuthedRequest) {
    return this.maintenance.doneSchedule(id, req.user.name);
  }

  @Get('log')
  listLog() {
    return this.maintenance.listLog();
  }

  @Post('log')
  createLog(@Body() dto: CreateMaintenanceLogDto, @Req() req: AuthedRequest) {
    return this.maintenance.createLog(dto, req.user.name);
  }

  @Patch('log/:id')
  updateLog(@Param('id') id: string, @Body() dto: UpdateMaintenanceLogDto) {
    return this.maintenance.updateLog(id, dto);
  }

  @Delete('log/:id')
  deleteLog(@Param('id') id: string) {
    return this.maintenance.deleteLog(id);
  }
}
