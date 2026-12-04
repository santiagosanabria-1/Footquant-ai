import { Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { REDIS } from '../../../../infrastructure/redis/redis.module.js';
import type { HealthProbe } from '../../application/ports/health-probe.port.js';
import { raceWithSignal } from './race-with-signal.js';

@Injectable()
export class RedisProbe implements HealthProbe {
  readonly name = 'redis';

  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  async check(signal: AbortSignal): Promise<void> {
    const reply = await raceWithSignal(this.redis.ping(), signal);
    if (reply !== 'PONG') {
      throw new Error(`Respuesta inesperada de Redis: ${String(reply)}`);
    }
  }
}
