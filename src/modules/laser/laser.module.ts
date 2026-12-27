import { Module } from '@nestjs/common';
import { LaserController } from './laser.controller';
import { LaserService } from './laser.service';

@Module({
  controllers: [LaserController],
  providers: [LaserService],
  exports: [LaserService],
})
export class LaserModule {}
