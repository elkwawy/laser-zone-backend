import { BadRequestException, Controller, Get, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Roles } from '../../auth/roles.decorator';
import { AuthedRequest } from '../../auth/auth.types';
import { ReportPeriod, ReportsService } from './reports.service';

const parsePeriod = (raw?: string): ReportPeriod => {
  if (raw === undefined) return 'month';
  if (raw === 'week' || raw === 'month' || raw === 'all') return raw;
  throw new BadRequestException('period لازم تبقى week أو month أو all');
};

@ApiTags('reports')
@ApiBearerAuth()
@Roles(Role.partner, Role.accountant) // technician: forbidden
@Controller('reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('summary')
  @ApiOperation({ summary: 'ملخص فترة + سلسلة شهور + قابل للتوزيع + نواقص' })
  @ApiQuery({ name: 'period', required: false, enum: ['week', 'month', 'all'] })
  summary(@Query('period') period?: string) {
    return this.reports.report(parsePeriod(period));
  }
}

@ApiTags('dashboard')
@ApiBearerAuth()
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly reports: ReportsService) {}

  @Get('summary')
  @ApiOperation({
    summary: 'أرقام لوحة التحكم — بتتفلتر حسب الدور (الفني من غير أي فلوس)',
  })
  summary(@Req() req: AuthedRequest) {
    return this.reports.dashboard(req.user.role);
  }
}
