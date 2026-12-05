import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  envelope,
  setupClient as setup,
} from '../../../../../test/support/api-football-harness.js';
import {
  InvalidResponseError,
  ProviderUnavailableError,
  QuotaExhaustedError,
} from '../../domain/errors.js';
import type { ProviderRequest } from './api-football.client.js';

// Todas las respuestas de este archivo son sintéticas: ningún test llama al proveedor real.

const itemsSchema = z.array(z.object({ id: z.number().int() }));

function req(
  overrides: Partial<ProviderRequest<Array<{ id: number }>>> = {},
): ProviderRequest<Array<{ id: number }>> {
  return {
    endpoint: '/fixtures',
    params: { league: 39, season: 2026 },
    schema: itemsSchema,
    priority: 'normal',
    cacheTtlSeconds: 0,
    ...overrides,
  };
}

describe('ApiFootballClient', () => {
  it('petición correcta: URL y header verificados, cuota reservada, Zod y registro', async () => {
    const t = setup([{ status: 200, body: envelope([{ id: 1, extra: 'x' }]) }]);
    const result = await t.client.get(req());
    expect(result).toEqual({
      data: [{ id: 1 }],
      results: 1,
      paging: { current: 1, total: 1 },
      fromCache: false,
    });
    expect(t.requests[0]?.url).toBe(
      'https://v3.football.api-sports.io/fixtures?league=39&season=2026',
    );
    expect(t.requests[0]?.headers).toEqual({ 'x-apisports-key': 'clave-de-prueba' });
    expect(t.ledger.used).toBe(1);
    expect(t.limiter.acquired).toBe(1);
    expect(t.log.entries).toHaveLength(1);
    expect(t.log.entries[0]).toMatchObject({
      endpoint: '/fixtures',
      statusCode: 200,
      fromCache: false,
      quotaCost: 1,
      errorCode: null,
      durationMs: 25,
    });
    expect(JSON.stringify(t.log.entries)).not.toContain('clave-de-prueba');
  });

  it('reintenta 5xx/429/timeout con backoff; cada intento reserva cuota', async () => {
    const timeout = Object.assign(new Error('timeout'), { name: 'TimeoutError' });
    const t = setup([{ status: 503 }, timeout, { status: 200, body: envelope([{ id: 2 }]) }]);
    const result = await t.client.get(req());
    expect(result.data).toEqual([{ id: 2 }]);
    expect(t.ledger.used).toBe(3);
    expect(t.slept).toEqual([500, 1_000]);
    expect(t.log.entries.map((e) => e.errorCode)).toEqual(['http_503', 'timeout', null]);
  });

  it('tras agotar los intentos lanza ProviderUnavailable con el último código', async () => {
    const t = setup([{ status: 500 }, { status: 429 }, { status: 499 }]);
    await expect(t.client.get(req())).rejects.toMatchObject({
      name: 'ProviderUnavailableError',
      reason: 'http_499',
    });
    expect(t.ledger.used).toBe(3);
  });

  it('4xx distintos de 429 no se reintentan', async () => {
    const t = setup([{ status: 403 }]);
    await expect(t.client.get(req())).rejects.toMatchObject({ reason: 'http_403' });
    expect(t.requests).toHaveLength(1);
  });

  it('errors no vacío con HTTP 200 es un fallo y no se reintenta (array u objeto)', async () => {
    for (const errors of [{ token: 'mensaje' }, ['mensaje']]) {
      const t = setup([{ status: 200, body: envelope([], { errors, results: 0 }) }]);
      await expect(t.client.get(req())).rejects.toBeInstanceOf(InvalidResponseError);
      expect(t.requests).toHaveLength(1);
      expect(t.log.entries[0]?.errorCode).toBe('provider_errors');
    }
  });

  it('sobre o respuesta fuera de contrato → InvalidResponse sin reintento', async () => {
    const bad = setup([{ status: 200, body: { _synthetic: true, response: [] } }]);
    await expect(bad.client.get(req())).rejects.toMatchObject({ reason: 'invalid_envelope' });
    const wrong = setup([{ status: 200, body: envelope([{ id: 'no-numérico' }]) }]);
    await expect(wrong.client.get(req())).rejects.toMatchObject({ reason: 'invalid_response' });
    expect(wrong.requests).toHaveLength(1);
  });

  it('sin cuota no sale ninguna petición y queda registrado', async () => {
    const t = setup([]);
    t.ledger.used = 85;
    await expect(t.client.get(req())).rejects.toBeInstanceOf(QuotaExhaustedError);
    expect(t.requests).toHaveLength(0);
    expect(t.log.entries[0]).toMatchObject({
      errorCode: 'quota_exhausted',
      quotaCost: 0,
      statusCode: null,
    });
  });

  it('la prioridad alta puede usar la reserva de seguridad', async () => {
    const t = setup([{ status: 200, body: envelope([]) }]);
    t.ledger.used = 85;
    await expect(t.client.get(req({ priority: 'high' }))).resolves.toMatchObject({ data: [] });
  });

  it('si el limitador no puede garantizar el ritmo no se gasta cuota', async () => {
    const t = setup([]);
    t.limiter.fail = new ProviderUnavailableError('rate_limiter_unavailable');
    await expect(t.client.get(req())).rejects.toMatchObject({ reason: 'rate_limiter_unavailable' });
    expect(t.ledger.used).toBe(0);
    expect(t.requests).toHaveLength(0);
  });

  it('sin API key no llama al proveedor ni consume cuota', async () => {
    const t = setup([], { apiKey: undefined });
    await expect(t.client.get(req())).rejects.toMatchObject({ reason: 'missing_api_key' });
    expect(t.ledger.used).toBe(0);
    expect(t.requests).toHaveLength(0);
  });

  it('caché: el segundo get no llama al proveedor ni consume cuota', async () => {
    const t = setup([{ status: 200, body: envelope([{ id: 3 }]) }]);
    await t.client.get(req({ cacheTtlSeconds: 600 }));
    const second = await t.client.get(
      req({ cacheTtlSeconds: 600, params: { season: 2026, league: 39 } }),
    );
    expect(second).toMatchObject({ data: [{ id: 3 }], fromCache: true });
    expect(t.requests).toHaveLength(1);
    expect(t.ledger.used).toBe(1);
    expect([...t.cache.store.values()][0]?.ttl).toBe(600);
    expect(t.log.entries.map((e) => e.fromCache)).toEqual([false, true]);
  });

  it('una entrada de caché corrupta se descarta y se vuelve a pedir', async () => {
    const t = setup([{ status: 200, body: envelope([{ id: 4 }]) }]);
    t.cache.store.set('/fixtures?league=39&season=2026', { value: '{no-json', ttl: 1 });
    await expect(t.client.get(req({ cacheTtlSeconds: 60 }))).resolves.toMatchObject({
      fromCache: false,
    });
  });

  it('peticiones concurrentes idénticas comparten una sola llamada', async () => {
    const t = setup([{ status: 200, body: envelope([{ id: 5 }]) }]);
    const [a, b] = await Promise.all([t.client.get(req()), t.client.get(req())]);
    expect(a).toEqual(b);
    expect(t.requests).toHaveLength(1);
  });

  it('el circuito se abre tras fallos consecutivos y corta sin gastar cuota', async () => {
    const t = setup([{ status: 500 }, { status: 500 }], {
      maxAttempts: 1,
      breaker: { failureThreshold: 2, openMs: 60_000 },
    });
    await expect(t.client.get(req())).rejects.toBeInstanceOf(ProviderUnavailableError);
    await expect(t.client.get(req())).rejects.toBeInstanceOf(ProviderUnavailableError);
    expect(t.client.circuitState).toBe('open');
    await expect(t.client.get(req())).rejects.toMatchObject({ reason: 'circuit_open' });
    expect(t.ledger.used).toBe(2);
    expect(t.log.entries.at(-1)).toMatchObject({ errorCode: 'circuit_open', quotaCost: 0 });
  });

  it('/status no consume cuota (quotaCost 0)', async () => {
    const statusSchema = z.object({
      requests: z.object({ current: z.number(), limit_day: z.number() }),
    });
    const t = setup([
      {
        status: 200,
        body: {
          _synthetic: true,
          get: 'status',
          parameters: [],
          errors: [],
          results: 1,
          response: { requests: { current: 12, limit_day: 100 } },
        },
      },
    ]);
    const result = await t.client.get({
      endpoint: '/status',
      params: {},
      schema: statusSchema,
      priority: 'normal',
      cacheTtlSeconds: 0,
      quotaCost: 0,
    });
    expect(result).toMatchObject({
      data: { requests: { current: 12, limit_day: 100 } },
      paging: null,
    });
    expect(t.ledger.used).toBe(0);
    expect(t.log.entries[0]?.quotaCost).toBe(0);
  });

  it('reconcilia la cuota y el ritmo con las cabeceras del proveedor', async () => {
    const t = setup([
      {
        status: 200,
        body: envelope([]),
        headers: {
          'x-ratelimit-requests-limit': '100',
          'x-ratelimit-requests-remaining': '58',
          'X-RateLimit-Limit': '10',
        },
      },
    ]);
    await t.client.get(req());
    expect(t.ledger.reconciled).toEqual([{ used: 42, limit: 100 }]);
    expect(t.limiter.observed).toEqual([10]);
  });

  it('un fallo al escribir el registro no tumba la petición', async () => {
    const t = setup([{ status: 200, body: envelope([]) }]);
    t.log.record = () => Promise.reject(new Error('BD caída'));
    await expect(t.client.get(req())).resolves.toMatchObject({ data: [] });
  });
});
