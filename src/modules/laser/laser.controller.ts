import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Roles } from '../../auth/roles.decorator';
import { LaserService } from './laser.service';
import {
  CreateMachineDto,
  MachineActionDto,
  ManualSessionDto,
  PauseSessionDto,
  StartSessionDto,
  UpdateMachineDto,
  UpdateSessionDto,
} from './laser.dto';

/** Laser tracking: partner + technician. Accountant has no laser access. */
@ApiTags('laser')
@ApiBearerAuth()
@Roles(Role.partner, Role.technician)
@Controller('laser')
export class LaserController {
  constructor(private readonly laser: LaserService) {}

  @Get('today')
  @ApiOperation({ summary: 'حالة النهاردة: ماكينات + جلسات + توقفات + طلبيات للاختيار (من غير أسعار)' })
  @ApiQuery({ name: 'date', required: false, example: '2026-12-27' })
  today(@Query('date') date?: string) {
    return this.laser.today(date);
  }

  @Get('machines')
  listMachines() {
    return this.laser.listMachines();
  }

  @Post('machines')
  createMachine(@Body() dto: CreateMachineDto) {
    return this.laser.createMachine(dto);
  }

  @Patch('machines/:id')
  updateMachine(@Param('id') id: string, @Body() dto: UpdateMachineDto) {
    return this.laser.updateMachine(id, dto);
  }

  @Delete('machines/:id')
  deleteMachine(@Param('id') id: string) {
    return this.laser.deleteMachine(id);
  }

  @Post('sessions/start')
  @ApiOperation({ summary: 'بدء جلسة على طلبية (أو استئناف نفس الشغلانة بعد توقف)' })
  start(@Body() dto: StartSessionDto) {
    return this.laser.start(dto.machineId, dto.orderId);
  }

  @Post('sessions/pause')
  @ApiOperation({ summary: 'توقف مؤقت بسبب — الجلسة بتتسجل وفترة التوقف بتتفتح' })
  pause(@Body() dto: PauseSessionDto) {
    return this.laser.pause(dto.machineId, dto.reason, dto.note);
  }

  @Post('sessions/resume')
  resume(@Body() dto: MachineActionDto) {
    return this.laser.resume(dto.machineId);
  }

  @Post('sessions/finish-day')
  @ApiOperation({
    summary: 'إنهاء شغلانة اليوم — بيجمع الدقايق وبيحدث طلبية العميل (المحسوب يتغير والنهائي المتفق عليه يفضل)',
  })
  finishDay(@Body() dto: MachineActionDto) {
    return this.laser.finishDay(dto.machineId);
  }

  @Post('sessions/manual')
  @ApiOperation({ summary: 'إدخال جلسة يدويًا بوقتين أو بعدد دقايق' })
  manual(@Body() dto: ManualSessionDto) {
    return this.laser.manualSession(dto);
  }

  @Get('sessions')
  @ApiQuery({ name: 'date', required: false })
  listSessions(@Query('date') date?: string) {
    return this.laser.listSessions(date);
  }

  @Patch('sessions/:id')
  updateSession(@Param('id') id: string, @Body() dto: UpdateSessionDto) {
    return this.laser.updateSession(id, dto);
  }

  @Delete('sessions/:id')
  deleteSession(@Param('id') id: string) {
    return this.laser.deleteSession(id);
  }
}
