import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  async onModuleInit() {
    try {
      await this.$connect();
    } catch (error) {
      // Serverless: do not crash the whole function when the database is
      // unreachable/misconfigured. Health stays up; DB routes return errors
      // until DATABASE_URL (Neon) is set correctly.
      this.logger.error(
        'Database connection failed at startup; check DATABASE_URL.',
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
