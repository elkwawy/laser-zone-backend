import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Roles } from '../../auth/roles.decorator';
import { SuppliersService } from './suppliers.service';
import {
  CreateSupplierInvoiceDto,
  SupplierPaymentDto,
  UpdateSupplierInvoiceDto,
} from './suppliers.dto';

@ApiTags('suppliers')
@ApiBearerAuth()
@Roles(Role.partner, Role.accountant) // technician: forbidden
@Controller('suppliers')
export class SuppliersController {
  constructor(private readonly suppliers: SuppliersService) {}

  @Get()
  @ApiOperation({ summary: 'فواتير الموردين مع المتبقي والحالة والإجماليات' })
  overview() {
    return this.suppliers.overview();
  }

  @Get('list')
  @ApiOperation({ summary: 'الموردين مجمعين بإجمالياتهم' })
  listSuppliers() {
    return this.suppliers.suppliers();
  }

  @Get('invoices')
  list() {
    return this.suppliers.list();
  }

  @Post('invoices')
  create(@Body() dto: CreateSupplierInvoiceDto) {
    return this.suppliers.create(dto);
  }

  @Patch('invoices/:id')
  update(@Param('id') id: string, @Body() dto: UpdateSupplierInvoiceDto) {
    return this.suppliers.update(id, dto);
  }

  @Delete('invoices/:id')
  remove(@Param('id') id: string) {
    return this.suppliers.remove(id);
  }

  @Post('invoices/:id/payments')
  @ApiOperation({ summary: 'دفعة للمورد — ممنوع الدفع زيادة عن المتبقي' })
  addPayment(@Param('id') id: string, @Body() dto: SupplierPaymentDto) {
    return this.suppliers.addPayment(id, dto);
  }
}
