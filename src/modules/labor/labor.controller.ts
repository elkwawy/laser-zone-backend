import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Roles } from '../../auth/roles.decorator';
import { AuthedRequest } from '../../auth/auth.types';
import { LaborService } from './labor.service';
import {
  ArchiveWorkerDto,
  CreateDistributionDto,
  CreateEvaluationDto,
  CreatePartnerDto,
  CreateWorkerDto,
  UpdatePartnerDto,
  UpdateRoundDto,
  UpdateWorkerDto,
} from './labor.dto';

/**
 * Labor & partners. Technician: forbidden entirely (wages/profit are financial).
 * Accountant: read-only. Writes and payout confirmation: partner only.
 */
@ApiTags('labor')
@ApiBearerAuth()
@Roles(Role.partner, Role.accountant)
@Controller('labor')
export class LaborController {
  constructor(private readonly labor: LaborService) {}

  @Get()
  @ApiOperation({ summary: 'عمال + شركاء + توزيعات + الجولة الحالية + المبلغ المقترح للتوزيع' })
  overview() {
    return this.labor.overview();
  }

  @Get('workers')
  listWorkers() {
    return this.labor.listWorkers();
  }

  @Roles(Role.partner)
  @Post('workers')
  createWorker(@Body() dto: CreateWorkerDto) {
    return this.labor.createWorker(dto);
  }

  @Roles(Role.partner)
  @Patch('workers/:id')
  updateWorker(@Param('id') id: string, @Body() dto: UpdateWorkerDto) {
    return this.labor.updateWorker(id, dto);
  }

  @Roles(Role.partner)
  @Delete('workers/:id')
  deleteWorker(@Param('id') id: string) {
    return this.labor.deleteWorker(id);
  }

  @Roles(Role.partner)
  @Post('workers/:id/evaluations')
  evaluate(@Param('id') id: string, @Body() dto: CreateEvaluationDto) {
    return this.labor.evaluate(id, dto);
  }

  @Roles(Role.partner)
  @Post('workers/:id/archive')
  archive(@Param('id') id: string, @Body() dto: ArchiveWorkerDto) {
    return this.labor.archiveWorker(id, dto);
  }

  @Roles(Role.partner)
  @Post('workers/:id/restore')
  restore(@Param('id') id: string) {
    return this.labor.restoreWorker(id);
  }

  @Get('partners')
  listPartners() {
    return this.labor.listPartners();
  }

  @Roles(Role.partner)
  @Post('partners')
  createPartner(@Body() dto: CreatePartnerDto) {
    return this.labor.createPartner(dto);
  }

  @Roles(Role.partner)
  @Patch('partners/:id')
  updatePartner(@Param('id') id: string, @Body() dto: UpdatePartnerDto) {
    return this.labor.updatePartner(id, dto);
  }

  @Roles(Role.partner)
  @Delete('partners/:id')
  deletePartner(@Param('id') id: string) {
    return this.labor.deletePartner(id);
  }

  @Get('distributions')
  listDistributions() {
    return this.labor.listDistributions();
  }

  @Roles(Role.partner)
  @Post('distributions')
  @ApiOperation({ summary: 'إنشاء توزيعة (pending) لشريك — شريك بس' })
  createDistribution(@Body() dto: CreateDistributionDto) {
    return this.labor.createDistribution(dto);
  }

  @Roles(Role.partner)
  @Post('distributions/:id/confirm')
  @ApiOperation({ summary: 'تأكيد صرف نصيب الشريك — شريك بس، المحاسب ممنوع' })
  confirmDistribution(@Param('id') id: string, @Req() req: AuthedRequest) {
    return this.labor.confirmDistribution(id, req.user.name);
  }

  @Roles(Role.partner)
  @Delete('distributions/:id')
  deleteDistribution(@Param('id') id: string) {
    return this.labor.deleteDistribution(id);
  }

  @Get('round')
  getRound() {
    return this.labor.getRound();
  }

  @Roles(Role.partner)
  @Put('round')
  updateRound(@Body() dto: UpdateRoundDto) {
    return this.labor.updateRound(dto);
  }
}
