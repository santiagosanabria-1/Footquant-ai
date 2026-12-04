import { Module } from '@nestjs/common';
import { CheckReadinessUseCase } from './application/check-readiness.use-case.js';
import { HEALTH_PROBES, type HealthProbe } from './application/ports/health-probe.port.js';
import { HealthController } from './infrastructure/http/health.controller.js';
import { AnalyticsEngineProbe } from './infrastructure/probes/analytics-engine.probe.js';
import { PostgresProbe } from './infrastructure/probes/postgres.probe.js';
import { RedisProbe } from './infrastructure/probes/redis.probe.js';

@Module({
  controllers: [HealthController],
  providers: [
    PostgresProbe,
    RedisProbe,
    AnalyticsEngineProbe,
    {
      provide: HEALTH_PROBES,
      inject: [PostgresProbe, RedisProbe, AnalyticsEngineProbe],
      useFactory: (...probes: HealthProbe[]): readonly HealthProbe[] => probes,
    },
    CheckReadinessUseCase,
  ],
})
export class AdministrationModule {}
