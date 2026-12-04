import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { REDIS } from '../../../../infrastructure/redis/redis.module.js';
import type { LoginRateLimiter } from '../../application/ports/login-rate-limiter.port.js';

export const LOGIN_ATTEMPTS_PER_WINDOW = 20;
export const LOGIN_WINDOW_SECONDS = 15 * 60;

/** Ventana fija en Redis: INCR + EXPIRE en el primer intento de la ventana. */
@Injectable()
export class RedisLoginRateLimiter implements LoginRateLimiter {
  private readonly logger = new Logger(RedisLoginRateLimiter.name);

  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  async consume(key: string): Promise<boolean> {
    const redisKey = `fq:login-attempts:${key}`;
    try {
      const attempts = await this.redis.incr(redisKey);
      if (attempts === 1) {
        await this.redis.expire(redisKey, LOGIN_WINDOW_SECONDS);
      }
      return attempts <= LOGIN_ATTEMPTS_PER_WINDOW;
    } catch (error) {
      // Si Redis no responde se permite el intento: el bloqueo por cuenta (en PostgreSQL)
      // sigue protegiendo contra fuerza bruta. Se registra para que no pase desapercibido.
      this.logger.warn({ err: error }, 'Limitador de login no disponible; se permite el intento');
      return true;
    }
  }
}
