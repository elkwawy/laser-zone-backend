import { Body, Controller, Delete, Get, Param, Patch, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthedRequest } from '../../auth/auth.types';
import { InventoryService } from './inventory.service';
import {
  CreateSparePartDto,
  CreateStockItemDto,
  CreateWithdrawalDto,
  UpdateSparePartDto,
  UpdateStockItemDto,
} from './inventory.dto';

/** Inventory is quantities only (no prices) — all three roles may use it. */
@ApiTags('inventory')
@ApiBearerAuth()
@Controller('inventory')
export class InventoryController {
  constructor(private readonly inventory: InventoryService) {}

  @Get()
  @ApiOperation({ summary: 'خامات + قطع غيار + سحوبات' })
  overview() {
    return this.inventory.overview();
  }

  @Get('materials')
  listMaterials() {
    return this.inventory.listMaterials();
  }

  @Post('materials')
  @ApiOperation({ summary: 'إضافة خامة — نفس الخامة والتخن بيندمجوا على الموجود' })
  createMaterial(@Body() dto: CreateStockItemDto) {
    return this.inventory.createMaterial(dto);
  }

  @Patch('materials/:id')
  updateMaterial(@Param('id') id: string, @Body() dto: UpdateStockItemDto) {
    return this.inventory.updateMaterial(id, dto);
  }

  @Delete('materials/:id')
  deleteMaterial(@Param('id') id: string) {
    return this.inventory.deleteMaterial(id);
  }

  @Get('spare-parts')
  listSpareParts() {
    return this.inventory.listSpareParts();
  }

  @Post('spare-parts')
  createSparePart(@Body() dto: CreateSparePartDto) {
    return this.inventory.createSparePart(dto);
  }

  @Patch('spare-parts/:id')
  updateSparePart(@Param('id') id: string, @Body() dto: UpdateSparePartDto) {
    return this.inventory.updateSparePart(id, dto);
  }

  @Delete('spare-parts/:id')
  deleteSparePart(@Param('id') id: string) {
    return this.inventory.deleteSparePart(id);
  }

  @Get('withdrawals')
  listWithdrawals() {
    return this.inventory.listWithdrawals();
  }

  @Post('withdrawals')
  @ApiOperation({ summary: 'سحب خامة — بينقص من المخزون وبيتحقق من الكمية' })
  createWithdrawal(@Body() dto: CreateWithdrawalDto, @Req() req: AuthedRequest) {
    return this.inventory.createWithdrawal(dto, req.user.name);
  }

  @Delete('withdrawals/:id')
  @ApiOperation({ summary: 'حذف سحب — الكمية بترجع للمخزون' })
  deleteWithdrawal(@Param('id') id: string) {
    return this.inventory.deleteWithdrawal(id);
  }
}
