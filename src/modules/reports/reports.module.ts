import { Module } from '@nestjs/common';
import { LaborModule } from '../labor/labor.module';
import { DashboardController, ReportsController } from './reports.controller';
import { ReportsService } from './reports.service';

@Module({
  imports: [LaborModule],
  controllers: [ReportsController, DashboardController],
  providers: [ReportsService],
  exports: [ReportsService],
})
export class ReportsModule {}
