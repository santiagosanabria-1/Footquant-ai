import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { RequestMethod } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module.js';
import { parseEnv } from './config/env.js';

// En desarrollo se carga el .env de la raíz del monorepo; en producción solo el entorno real.
const rootEnv = resolve(import.meta.dirname, '../../../.env');
if (process.env['NODE_ENV'] !== 'production' && existsSync(rootEnv)) {
  process.loadEnvFile(rootEnv);
}

async function bootstrap(): Promise<void> {
  const env = parseEnv(process.env);

  const app = await NestFactory.create<NestExpressApplication>(AppModule.forRoot(env), {
    bufferLogs: true,
  });
  app.useLogger(app.get(Logger));
  app.disable('x-powered-by');
  app.enableShutdownHooks();
  app.setGlobalPrefix('v1', {
    exclude: [{ path: 'health/{*path}', method: RequestMethod.ALL }],
  });
  app.enableCors({ origin: env.WEB_ORIGIN, credentials: true });

  if (env.NODE_ENV !== 'production') {
    const config = new DocumentBuilder()
      .setTitle('FootQuant AI API')
      .setDescription('API REST de FootQuant AI (Fase 1: salud del sistema).')
      .setVersion('0.1.0')
      .build();
    SwaggerModule.setup('docs', app, () => SwaggerModule.createDocument(app, config));
  }

  await app.listen(env.API_PORT);
}

await bootstrap();
