import { Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { REDIS } from '../../../../infrastructure/redis/redis.module.js';
import type { ProviderRateLimiter } from '../../application/ports/provider-rate-limiter.port.js';
import { ProviderUnavailableError } from '../../domain/errors.js';
import { INGESTION_RUNTIME, type IngestionRuntime } from '../runtime.js';

export const PROVIDER_RATE_LIMIT_CONFIG = Symbol('PROVIDER_RATE_LIMIT_CONFIG');

export interface ProviderRateLimitConfig {
  readonly provider: string;
  /** Solicitudes por minuto configuradas (techo propio). */
  readonly perMinute: number;
  /** Fracción del límite informado por el proveedor que se usa como máximo (margen). */
  readonly providerLimitMargin: number;
  /** Espera máxima por turno antes de rendirse. */
  readonly maxWaitMs: number;
}

const MINUTE_MS = 60_000;

/**
 * Ventana fija por minuto en Redis (compartida entre procesos). Si no hay turno, espera al
 * minuto siguiente. Si Redis falla se lanza `ProviderUnavailableError`: sin limitador no se
 * llama al proveedor, porque un pico puede provocar un bloqueo del firewall sin aviso.
 */
@Injectable()
export class RedisProviderRateLimiter implements ProviderRateLimiter {
  private effectivePerMinute: number;

  constructor(
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(PROVIDER_RATE_LIMIT_CONFIG) private readonly config: ProviderRateLimitConfig,
    @Inject(INGESTION_RUNTIME) private readonly runtime: IngestionRuntime,
  ) {
    this.effectivePerMinute = config.perMinute;
  }

  get perMinute(): number {
    return this.effectivePerMinute;
  }

  observeProviderLimit(perMinute: number): void {
    if (!Number.isInteger(perMinute) || perMinute < 1) return;
    const withMargin = Math.max(1, Math.floor(perMinute * this.config.providerLimitMargin));
    this.effectivePerMinute = Math.min(this.config.perMinute, withMargin);
  }

  async acquire(): Promise<void> {
    const deadline = this.runtime.nowMs() + this.config.maxWaitMs;
    for (;;) {
      const now = this.runtime.nowMs();
      const window = Math.floor(now / MINUTE_MS);
      const key = `fq:provider-rate:${this.config.provider}:${window}`;
      let count: number;
      try {
        count = await this.redis.incr(key);
        if (count === 1) await this.redis.pexpire(key, 2 * MINUTE_MS);
      } catch (error) {
        throw new ProviderUnavailableError('rate_limiter_unavailable', { cause: error });
      }
      if (count <= this.effectivePerMinute) return;

      const waitMs = (window + 1) * MINUTE_MS - now + 50;
      if (now + waitMs > deadline) {
        throw new ProviderUnavailableError('rate_limited_locally');
      }
      await this.runtime.sleep(waitMs);
    }
  }
}
