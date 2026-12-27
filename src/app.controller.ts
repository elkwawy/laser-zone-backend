import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from './auth/roles.decorator';

@ApiTags('health')
@Controller()
export class AppController {
  @Public()
  @Get('health')
  @ApiOperation({ summary: 'فحص إن السيرفر شغال' })
  health() {
    return { status: 'ok', service: 'laser-zoom-backend', time: new Date().toISOString() };
  }
}
