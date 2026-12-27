import { INestApplication, ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AllExceptionsFilter } from './common/http-exception.filter';
import { SerializeInterceptor } from './common/serialize';

/**
 * Shared app configuration for local dev (main.ts) and Vercel serverless
 * (serverless.ts) so both behave identically.
 */
export function configureApp(app: INestApplication) {
  app.setGlobalPrefix('api');

  const corsOrigins = (process.env.CORS_ORIGIN || process.env.FRONTEND_URL || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  app.enableCors({
    origin: [
      'http://localhost:5173',
      'http://localhost:4173',
      ...corsOrigins,
    ],
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.useGlobalFilters(new AllExceptionsFilter());
  app.useGlobalInterceptors(new SerializeInterceptor());

  const config = new DocumentBuilder()
    .setTitle('Laser Zoom API')
    .setDescription(
      'باك إند إدارة مصنع ليزر زوم — NestJS + Prisma + PostgreSQL. ' +
        'سجل دخول من POST /api/auth/login وحط التوكن في Authorize.',
    )
    .setVersion('0.1.0')
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document);

  return app;
}
