import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Roles } from '../../auth/roles.decorator';
import { OrdersService } from './orders.service';
import { CreateOrderDto, OrderPaymentDto, UpdateOrderDto } from './orders.dto';

@ApiTags('orders')
@ApiBearerAuth()
@Roles(Role.partner, Role.accountant) // technician: forbidden (financial data)
@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Get()
  @ApiQuery({ name: 'source', required: false, enum: ['factory', 'client'] })
  @ApiQuery({ name: 'search', required: false })
  list(@Query('source') source?: string, @Query('search') search?: string) {
    return this.orders.list({ source, search });
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.orders.get(id);
  }

  @Post()
  @ApiOperation({
    summary: 'طلبية جديدة — السيرفر بيحسب المحسوب/الخصم/النهائي وبيشتق الناقص',
  })
  create(@Body() dto: CreateOrderDto) {
    return this.orders.create(dto);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateOrderDto) {
    return this.orders.update(id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'حذف ناعم (soft delete)' })
  remove(@Param('id') id: string) {
    return this.orders.remove(id);
  }

  @Post(':id/payments')
  @ApiOperation({ summary: 'تسجيل دفعة من العميل — ممنوع الدفع زيادة عن المتبقي' })
  addPayment(@Param('id') id: string, @Body() dto: OrderPaymentDto) {
    return this.orders.addPayment(id, dto);
  }
}

@ApiTags('customers')
@ApiBearerAuth()
@Roles(Role.partner, Role.accountant)
@Controller('customers')
export class CustomersController {
  constructor(private readonly orders: OrdersService) {}

  @Get()
  @ApiOperation({ summary: 'العملاء مع إجماليات طلبياتهم والمتبقي عليهم' })
  list() {
    return this.orders.customers();
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.orders.customer(id);
  }
}
