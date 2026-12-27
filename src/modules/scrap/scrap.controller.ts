import { Body, Controller, Delete, Get, Param, Patch, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Roles } from '../../auth/roles.decorator';
import { AuthedRequest } from '../../auth/auth.types';
import { ScrapService } from './scrap.service';
import {
  CreateRemnantDto,
  CreateScrapLogDto,
  CreateScrapSaleDto,
  ReserveRemnantDto,
  UpdateRemnantDto,
  UpdateScrapLogDto,
  UpdateScrapSaleDto,
} from './scrap.dto';

/**
 * Scrap & remnants. Remnants + scrap log: all roles (technician works with
 * them). Sales/revenue: partner + accountant only — technician gets 403.
 */
@ApiTags('scrap')
@ApiBearerAuth()
@Controller('scrap')
export class ScrapController {
  constructor(private readonly scrap: ScrapService) {}

  @Get()
  @ApiOperation({ summary: 'فضلات + سجل هالك + مبيعات (المبيعات مخفية عن الفني)' })
  overview(@Req() req: AuthedRequest) {
    return this.scrap.overview(req.user.role);
  }

  @Get('remnants')
  listRemnants(@Req() req: AuthedRequest) {
    return this.scrap.listRemnants(req.user.role);
  }

  @Post('remnants')
  createRemnant(@Body() dto: CreateRemnantDto, @Req() req: AuthedRequest) {
    return this.scrap.createRemnant(dto, req.user.role);
  }

  @Patch('remnants/:id')
  updateRemnant(@Param('id') id: string, @Body() dto: UpdateRemnantDto, @Req() req: AuthedRequest) {
    return this.scrap.updateRemnant(id, dto, req.user.role);
  }

  @Delete('remnants/:id')
  deleteRemnant(@Param('id') id: string) {
    return this.scrap.deleteRemnant(id);
  }

  @Post('remnants/:id/reserve')
  reserve(@Param('id') id: string, @Body() dto: ReserveRemnantDto, @Req() req: AuthedRequest) {
    return this.scrap.reserve(id, dto, req.user.role);
  }

  @Post('remnants/:id/unreserve')
  unreserve(@Param('id') id: string, @Req() req: AuthedRequest) {
    return this.scrap.unreserve(id, req.user.role);
  }

  @Post('remnants/:id/use')
  @ApiOperation({ summary: 'استخدام فضلة — بتتشال من المخزون المتاح' })
  use(@Param('id') id: string) {
    return this.scrap.use(id);
  }

  @Get('log')
  listLog() {
    return this.scrap.listLog();
  }

  @Post('log')
  createLog(@Body() dto: CreateScrapLogDto) {
    return this.scrap.createLog(dto);
  }

  @Patch('log/:id')
  updateLog(@Param('id') id: string, @Body() dto: UpdateScrapLogDto) {
    return this.scrap.updateLog(id, dto);
  }

  @Delete('log/:id')
  deleteLog(@Param('id') id: string) {
    return this.scrap.deleteLog(id);
  }

  @Roles(Role.partner, Role.accountant)
  @Get('sales')
  listSales() {
    return this.scrap.listSales();
  }

  @Roles(Role.partner, Role.accountant)
  @Post('sales')
  createSale(@Body() dto: CreateScrapSaleDto) {
    return this.scrap.createSale(dto);
  }

  @Roles(Role.partner, Role.accountant)
  @Patch('sales/:id')
  updateSale(@Param('id') id: string, @Body() dto: UpdateScrapSaleDto) {
    return this.scrap.updateSale(id, dto);
  }

  @Roles(Role.partner, Role.accountant)
  @Delete('sales/:id')
  deleteSale(@Param('id') id: string) {
    return this.scrap.deleteSale(id);
  }
}
