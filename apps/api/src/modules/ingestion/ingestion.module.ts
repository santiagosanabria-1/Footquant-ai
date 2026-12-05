import { Module } from '@nestjs/common';
import { ENV, type Env } from '../../config/env.js';
import {
  API_USAGE_CONTEXT,
  GetApiUsageUseCase,
  type ApiUsageContext,
} from './application/get-api-usage.use-case.js';
import { API_REQUEST_LOG } from './application/ports/api-request-log.port.js';
import { API_USAGE_READ_REPOSITORY } from './application/ports/api-usage.read-repository.port.js';
import { FOOTBALL_DATA_PROVIDER } from './application/ports/football-data-provider.port.js';
import { PROVIDER_CACHE } from './application/ports/provider-cache.port.js';
import { PROVIDER_RATE_LIMITER } from './application/ports/provider-rate-limiter.port.js';
import { QUOTA_LEDGER } from './application/ports/quota-ledger.port.js';
import { SYNC_CATALOG_REPOSITORY } from './application/ports/sync-catalog.repository.port.js';
import { SYNC_RUN_RECORDER } from './application/ports/sync-run.recorder.port.js';
import { SyncUseCase } from './application/sync.use-case.js';
import { createQuotaPolicy } from './domain/quota.js';
import { ApiFootballProvider } from './infrastructure/api-football/api-football.provider.js';
import { RedisProviderCache } from './infrastructure/cache/redis-provider-cache.js';
import {
  API_FOOTBALL_CLIENT_CONFIG,
  ApiFootballClient,
  type ApiFootballClientConfig,
} from './infrastructure/http/api-football.client.js';
import {
  PrismaSyncCatalogRepository,
  SYNC_CATALOG_PROVIDER,
} from './infrastructure/persistence/prisma-sync-catalog.repository.js';
import { PrismaSyncRunRecorder } from './infrastructure/persistence/prisma-sync-run.recorder.js';
import { SyncScheduler } from './infrastructure/scheduling/sync.scheduler.js';
import { ApiUsageController } from './infrastructure/http/api-usage.controller.js';
import { PrismaApiUsageReadRepository } from './infrastructure/persistence/prisma-api-usage.read-repository.js';
import { PrismaApiRequestLog } from './infrastructure/persistence/prisma-api-request-log.js';
import {
  PrismaQuotaLedger,
  QUOTA_LEDGER_CONFIG,
  type QuotaLedgerConfig,
} from './infrastructure/persistence/prisma-quota-ledger.js';
import {
  PROVIDER_RATE_LIMIT_CONFIG,
  RedisProviderRateLimiter,
  type ProviderRateLimitConfig,
} from './infrastructure/resilience/redis-provider-rate-limiter.js';
import { INGESTION_RUNTIME, systemRuntime } from './infrastructure/runtime.js';

/** Identificador del proveedor en `quota_usage_daily` y `api_request_log`. */
export const API_FOOTBALL_PROVIDER = 'api-football';

/** Base verificada de la API (docs/API_INTEGRATION.md §2). */
export const API_FOOTBALL_BASE_URL = 'https://v3.football.api-sports.io/';

@Module({
  controllers: [ApiUsageController],
  providers: [
    { provide: INGESTION_RUNTIME, useValue: systemRuntime },
    {
      provide: QUOTA_LEDGER_CONFIG,
      inject: [ENV],
      useFactory: (env: Env): QuotaLedgerConfig => ({
        provider: API_FOOTBALL_PROVIDER,
        policy: createQuotaPolicy(env.API_FOOTBALL_DAILY_LIMIT, env.API_FOOTBALL_QUOTA_RESERVE),
      }),
    },
    {
      provide: PROVIDER_RATE_LIMIT_CONFIG,
      inject: [ENV],
      useFactory: (env: Env): ProviderRateLimitConfig => ({
        provider: API_FOOTBALL_PROVIDER,
        perMinute: env.API_FOOTBALL_REQUESTS_PER_MINUTE,
        providerLimitMargin: 0.8,
        maxWaitMs: 70_000,
      }),
    },
    {
      provide: API_FOOTBALL_CLIENT_CONFIG,
      inject: [ENV],
      useFactory: (env: Env): ApiFootballClientConfig => ({
        provider: API_FOOTBALL_PROVIDER,
        apiKey: env.API_FOOTBALL_KEY,
        baseUrl: API_FOOTBALL_BASE_URL,
        timeoutMs: 10_000,
        maxAttempts: 3,
        backoff: { baseMs: 1_000, maxMs: 8_000 },
        breaker: { failureThreshold: 5, openMs: 60_000 },
      }),
    },
    { provide: QUOTA_LEDGER, useClass: PrismaQuotaLedger },
    { provide: API_REQUEST_LOG, useClass: PrismaApiRequestLog },
    { provide: PROVIDER_CACHE, useClass: RedisProviderCache },
    { provide: PROVIDER_RATE_LIMITER, useClass: RedisProviderRateLimiter },
    ApiFootballClient,
    { provide: FOOTBALL_DATA_PROVIDER, useClass: ApiFootballProvider },
    { provide: SYNC_CATALOG_PROVIDER, useValue: API_FOOTBALL_PROVIDER },
    { provide: SYNC_CATALOG_REPOSITORY, useClass: PrismaSyncCatalogRepository },
    { provide: SYNC_RUN_RECORDER, useClass: PrismaSyncRunRecorder },
    SyncUseCase,
    SyncScheduler,
    { provide: API_USAGE_READ_REPOSITORY, useClass: PrismaApiUsageReadRepository },
    {
      provide: API_USAGE_CONTEXT,
      inject: [ENV, ApiFootballClient],
      useFactory: (env: Env, client: ApiFootballClient): ApiUsageContext => ({
        provider: API_FOOTBALL_PROVIDER,
        apiKeyConfigured: Boolean(env.API_FOOTBALL_KEY),
        syncEnabled: env.SYNC_ENABLED,
        circuitState: () => client.circuitState,
      }),
    },
    GetApiUsageUseCase,
  ],
  exports: [QUOTA_LEDGER, API_REQUEST_LOG, FOOTBALL_DATA_PROVIDER, SyncUseCase],
})
export class IngestionModule {}
