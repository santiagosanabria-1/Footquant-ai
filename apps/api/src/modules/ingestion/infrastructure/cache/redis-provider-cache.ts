import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { REDIS } from '../../../../infrastructure/redis/redis.module.js';
import type { ProviderCache } from '../../application/ports/provider-cache.port.js';

const PREFIX = 'fq:provider-cache:';

/**
 * Caché en Redis. Es una optimización: si Redis falla se registra y se sigue sin caché
 * (la cuota y el limitador siguen protegiendo al proveedor).
 */
@Injectable()
export class RedisProviderCache implements ProviderCache {
  private readonly logger = new Logger(RedisProviderCache.name);

  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  async get(key: string): Promise<string | null> {
    try {
      return await this.redis.get(PREFIX + key);
    } catch (error) {
      this.logger.warn({ err: error }, 'Caché del proveedor no disponible (lectura)');
      return null;
    }
  }

  async set(key: string, value: string, ttlSeconds: number): Promise<void> {
    try {
      await this.redis.set(PREFIX + key, value, 'EX', ttlSeconds);
    } catch (error) {
      this.logger.warn({ err: error }, 'Caché del proveedor no disponible (escritura)');
    }
  }
}
