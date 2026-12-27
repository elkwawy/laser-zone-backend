import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AuthModule } from './auth/auth.module';
import { PrismaModule } from './prisma/prisma.module';
import { UsersModule } from './modules/users/users.module';
import { ExpensesModule } from './modules/expenses/expenses.module';
import { OrdersModule } from './modules/orders/orders.module';
import { LaborModule } from './modules/labor/labor.module';
import { InventoryModule } from './modules/inventory/inventory.module';
import { LaserModule } from './modules/laser/laser.module';
import { ScrapModule } from './modules/scrap/scrap.module';
import { SuppliersModule } from './modules/suppliers/suppliers.module';
import { MaintenanceModule } from './modules/maintenance/maintenance.module';
import { ReportsModule } from './modules/reports/reports.module';
import { FilesModule } from './modules/files/files.module';

@Module({
  imports: [
    PrismaModule,
    AuthModule,
    UsersModule,
    ExpensesModule,
    OrdersModule,
    LaborModule,
    InventoryModule,
    LaserModule,
    ScrapModule,
    SuppliersModule,
    MaintenanceModule,
    ReportsModule,
    FilesModule,
  ],
  controllers: [AppController],
})
export class AppModule {}
