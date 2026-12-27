import { Module } from '@nestjs/common';
import { CustomersController, OrdersController } from './orders.controller';
import { OrdersService } from './orders.service';

@Module({
  controllers: [OrdersController, CustomersController],
  providers: [OrdersService],
  exports: [OrdersService],
})
export class OrdersModule {}
