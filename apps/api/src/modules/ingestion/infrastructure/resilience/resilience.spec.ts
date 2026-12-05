import type { Redis } from 'ioredis';
import { describe, expect, it } from 'vitest';
import { ProviderUnavailableError } from '../../domain/errors.js';
import type { IngestionRuntime } from '../runtime.js';
import { backoffDelay } from './backoff.js';
import { CircuitBreaker } from './circuit-breaker.js';
import { RedisProviderRateLimiter } from './redis-provider-rate-limiter.js';
import { SingleFlight } from './single-flight.js';

describe('SingleFlight', () => {
  it('comparte la promesa entre llamadas concurrentes con la misma clave', async () => {
    const flight = new SingleFlight();
    let calls = 0;
    let resolve!: (v: number) => void;
    const task = () => {
      calls += 1;
      return new Promise<number>((r) => (resolve = r));
    };
    const a = flight.run('k', task);
    const b = flight.run('k', task);
    resolve(7);
    expect(await Promise.all([a, b])).toEqual([7, 7]);
    expect(calls).toBe(1);
    // Terminada, una nueva llamada vuelve a ejecutar la tarea.
    const c = flight.run('k', task);
    resolve(8);
    expect(await c).toBe(8);
    expect(calls).toBe(2);
  });

  it('libera la clave también si la tarea falla', async () => {
    const flight = new SingleFlight();
    await expect(flight.run('k', () => Promise.reject(new Error('x')))).rejects.toThrow('x');
    expect(await flight.run('k', () => Promise.resolve(1))).toBe(1);
  });
});

describe('CircuitBreaker', () => {
  it('abre tras N fallos, deja una sola sonda tras el enfriamiento y se cierra si va bien', () => {
    let now = 0;
    const breaker = new CircuitBreaker({ failureThreshold: 3, openMs: 1_000 }, () => now);
    for (let i = 0; i < 3; i += 1) {
      expect(breaker.tryAcquire()).toBe(true);
      breaker.recordFailure();
    }
    expect(breaker.state).toBe('open');
    expect(breaker.tryAcquire()).toBe(false);
    now = 1_000;
    expect(breaker.state).toBe('half-open');
    expect(breaker.tryAcquire()).toBe(true);
    expect(breaker.tryAcquire()).toBe(false); // solo una sonda a la vez
    breaker.recordSuccess();
    expect(breaker.state).toBe('closed');
  });

  it('una sonda fallida reabre el circuito', () => {
    let now = 0;
    const breaker = new CircuitBreaker({ failureThreshold: 1, openMs: 1_000 }, () => now);
    breaker.recordFailure();
    now = 1_500;
    expect(breaker.tryAcquire()).toBe(true);
    breaker.recordFailure();
    expect(breaker.state).toBe('open');
  });

  it('un éxito reinicia el conteo de fallos consecutivos', () => {
    const breaker = new CircuitBreaker({ failureThreshold: 2, openMs: 1_000 }, () => 0);
    breaker.recordFailure();
    breaker.recordSuccess();
    breaker.recordFailure();
    expect(breaker.state).toBe('closed');
  });
});

describe('backoffDelay', () => {
  it('crece exponencialmente con tope y jitter completo', () => {
    const opts = { baseMs: 1_000, maxMs: 8_000 };
    expect(backoffDelay(0, opts, () => 0.999)).toBe(999);
    expect(backoffDelay(2, opts, () => 0.5)).toBe(2_000);
    expect(backoffDelay(10, opts, () => 0.5)).toBe(4_000);
    expect(backoffDelay(3, opts, () => 0)).toBe(0);
  });
});

/** Redis mínimo en memoria para INCR/PEXPIRE. */
function fakeRedis(fail = false) {
  const counters = new Map<string, number>();
  return {
    counters,
    redis: {
      incr: async (key: string) => {
        if (fail) throw new Error('ECONNREFUSED');
        const v = (counters.get(key) ?? 0) + 1;
        counters.set(key, v);
        return v;
      },
      pexpire: async () => 1,
    } as unknown as Redis,
  };
}

function runtime(start: number): IngestionRuntime & { slept: number[]; clock: { now: number } } {
  const clock = { now: start };
  const slept: number[] = [];
  return {
    clock,
    slept,
    fetch: () => Promise.reject(new Error('sin red en tests')),
    random: () => 0,
    nowMs: () => clock.now,
    sleep: async (ms) => {
      slept.push(ms);
      clock.now += ms;
    },
  };
}

describe('RedisProviderRateLimiter', () => {
  const config = { provider: 'p', perMinute: 2, providerLimitMargin: 0.8, maxWaitMs: 70_000 };

  it('deja pasar hasta el límite y espera al minuto siguiente', async () => {
    const { redis } = fakeRedis();
    const rt = runtime(60_000 * 100 + 10_000);
    const limiter = new RedisProviderRateLimiter(redis, config, rt);
    await limiter.acquire();
    await limiter.acquire();
    expect(rt.slept).toEqual([]);
    await limiter.acquire();
    expect(rt.slept).toEqual([50_050]);
  });

  it('se rinde si la espera supera el máximo', async () => {
    const { redis } = fakeRedis();
    const limiter = new RedisProviderRateLimiter(
      redis,
      { ...config, maxWaitMs: 1_000 },
      runtime(0),
    );
    await limiter.acquire();
    await limiter.acquire();
    await expect(limiter.acquire()).rejects.toMatchObject({ reason: 'rate_limited_locally' });
  });

  it('sin Redis no concede turno (protege del bloqueo del firewall)', async () => {
    const { redis } = fakeRedis(true);
    const limiter = new RedisProviderRateLimiter(redis, config, runtime(0));
    await expect(limiter.acquire()).rejects.toBeInstanceOf(ProviderUnavailableError);
  });

  it('solo ajusta el ritmo a la baja con margen sobre el límite del proveedor', () => {
    const { redis } = fakeRedis();
    const limiter = new RedisProviderRateLimiter(redis, { ...config, perMinute: 10 }, runtime(0));
    limiter.observeProviderLimit(300);
    expect(limiter.perMinute).toBe(10);
    limiter.observeProviderLimit(5);
    expect(limiter.perMinute).toBe(4);
    limiter.observeProviderLimit(0);
    expect(limiter.perMinute).toBe(4);
  });
});
