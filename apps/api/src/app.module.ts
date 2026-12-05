import { type DynamicModule, Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { LoggerModule } from 'nestjs-pino';
import { ProblemDetailsFilter } from './common/http/problem-details.filter.js';
import { resolveRequestId } from './common/http/request-id.js';
import { CLOCK, systemClock } from './common/time/clock.js';
import { ENV, type Env } from './config/env.js';
import { PrismaModule } from './infrastructure/prisma/prisma.module.js';
import { RedisModule } from './infrastructure/redis/redis.module.js';
import { AdministrationModule } from './modules/administration/administration.module.js';
import { FootballModule } from './modules/football/football.module.js';
import { IdentityModule } from './modules/identity/identity.module.js';
import { IngestionModule } from './modules/ingestion/ingestion.module.js';

/** Expone la configuración validada como proveedor global. */
@Module({})
class ConfigModule {
  static forEnv(env: Env): DynamicModule {
    return {
      module: ConfigModule,
      global: true,
      providers: [
        { provide: ENV, useValue: env },
        { provide: CLOCK, useValue: systemClock },
      ],
      exports: [ENV, CLOCK],
    };
  }
}

/** Cabeceras y campos que nunca deben aparecer en los logs. */
export const REDACTED_LOG_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers["x-csrf-token"]',
  'req.headers["x-apisports-key"]',
  'res.headers["set-cookie"]',
  '*.password',
  '*.passwordHash',
  '*.token',
];

@Module({})
export class AppModule {
  static forRoot(env: Env): DynamicModule {
    return {
      module: AppModule,
      imports: [
        ConfigModule.forEnv(env),
        LoggerModule.forRoot({
          pinoHttp: {
            level: env.LOG_LEVEL,
            genReqId: resolveRequestId,
            redact: { paths: REDACTED_LOG_PATHS, censor: '[REDACTED]' },
            // Los health checks son ruido en los logs.
            autoLogging: { ignore: (req) => req.url?.startsWith('/health') ?? false },
            ...(env.NODE_ENV === 'development'
              ? { transport: { target: 'pino-pretty', options: { singleLine: true } } }
              : {}),
          },
        }),
        PrismaModule,
        RedisModule,
        IdentityModule,
        FootballModule,
        AdministrationModule,
        IngestionModule,
      ],
      providers: [
        { provide: APP_FILTER, useClass: ProblemDetailsFilter },
      ],
    };
  }
}
