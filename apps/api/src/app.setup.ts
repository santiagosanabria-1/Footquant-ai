import { RequestMethod } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import type { Env } from './config/env.js';

/** Configuración HTTP común a main.ts y a los tests e2e (mismo comportamiento en ambos). */
export function configureApp(app: NestExpressApplication, env: Pick<Env, 'WEB_ORIGIN' | 'TRUST_PROXY'>): void {
  app.disable('x-powered-by');
  app.set('trust proxy', env.TRUST_PROXY);
  app.use(cookieParser());
  app.setGlobalPrefix('v1', {
    exclude: [{ path: 'health/{*path}', method: RequestMethod.ALL }],
  });
  app.enableCors({ origin: env.WEB_ORIGIN, credentials: true });
}
