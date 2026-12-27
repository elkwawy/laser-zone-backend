import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { ExpressAdapter } from '@nestjs/platform-express';
import express, { Express, Request, Response } from 'express';
import { AppModule } from './app.module';
import { configureApp } from './create-app';

/**
 * Vercel serverless entry. The Nest app instance is created once per
 * container and cached across warm invocations. The laser timer is
 * timestamp-based on the server, so cold starts do not lose time.
 */
const server: Express = express();
let ready: Promise<Express> | null = null;

async function bootstrap(): Promise<Express> {
  const app = await NestFactory.create(AppModule, new ExpressAdapter(server));
  configureApp(app);
  await app.init();
  return server;
}

export default async function handler(req: Request, res: Response) {
  if (!ready) {
    ready = bootstrap();
  }
  const app = await ready;
  app(req, res);
}
