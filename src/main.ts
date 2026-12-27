import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureApp } from './create-app';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  configureApp(app);

  const port = Number(process.env.PORT || 3000);
  await app.listen(port);
  console.log(`Laser Zoom API: http://localhost:${port}/api`);
  console.log(`Swagger docs:   http://localhost:${port}/api/docs`);
}

bootstrap();
