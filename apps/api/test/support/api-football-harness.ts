import type {
  ApiRequestLog,
  ApiRequestLogEntry,
} from '../../src/modules/ingestion/application/ports/api-request-log.port.js';
import type { ProviderCache } from '../../src/modules/ingestion/application/ports/provider-cache.port.js';
import type { ProviderRateLimiter } from '../../src/modules/ingestion/application/ports/provider-rate-limiter.port.js';
import type { QuotaLedger } from '../../src/modules/ingestion/application/ports/quota-ledger.port.js';
import { QuotaExhaustedError } from '../../src/modules/ingestion/domain/errors.js';
import {
  ceilingFor,
  type QuotaPriority,
  type QuotaSnapshot,
} from '../../src/modules/ingestion/domain/quota.js';
import {
  ApiFootballClient,
  type ApiFootballClientConfig,
} from '../../src/modules/ingestion/infrastructure/http/api-football.client.js';
import type { IngestionRuntime } from '../../src/modules/ingestion/infrastructure/runtime.js';

/**
 * Dobles de prueba del cliente de API-Football: `fetch` programado, cuota, registro, caché y
 * limitador en memoria. Todas las respuestas son sintéticas; nada sale a la red.
 */
export class MemoryLedger implements QuotaLedger {
  used = 0;
  reconciled: Array<{ used: number; limit: number }> = [];
  constructor(
    public limit = 100,
    public reserved = 15,
  ) {}
  private snap(): QuotaSnapshot {
    return {
      provider: 'api-football',
      day: new Date(0),
      used: this.used,
      limit: this.limit,
      reserved: this.reserved,
    };
  }
  async reserve(cost: number, priority: QuotaPriority) {
    if (this.used + cost > ceilingFor(this.limit, this.reserved, priority)) {
      throw new QuotaExhaustedError(priority, this.snap());
    }
    this.used += cost;
    return this.snap();
  }
  async reconcile(observed: { used: number; limit: number }) {
    this.reconciled.push(observed);
    this.used = Math.max(this.used, observed.used);
    this.limit = observed.limit;
    return this.snap();
  }
  async snapshot() {
    return this.snap();
  }
}

export class MemoryLog implements ApiRequestLog {
  entries: ApiRequestLogEntry[] = [];
  async record(entry: ApiRequestLogEntry) {
    this.entries.push(entry);
  }
}

export class MemoryCache implements ProviderCache {
  store = new Map<string, { value: string; ttl: number }>();
  async get(key: string) {
    return this.store.get(key)?.value ?? null;
  }
  async set(key: string, value: string, ttl: number) {
    this.store.set(key, { value, ttl });
  }
}

export class CountingLimiter implements ProviderRateLimiter {
  acquired = 0;
  observed: number[] = [];
  fail: Error | null = null;
  async acquire() {
    if (this.fail) throw this.fail;
    this.acquired += 1;
  }
  observeProviderLimit(perMinute: number) {
    this.observed.push(perMinute);
  }
}

export type Reply = { status: number; body?: unknown; headers?: Record<string, string> } | Error;

export function envelope(response: unknown, extra: Record<string, unknown> = {}) {
  return {
    _synthetic: true,
    get: 'fixtures',
    parameters: { league: '39' },
    errors: [],
    results: 1,
    paging: { current: 1, total: 1 },
    response,
    ...extra,
  };
}

export function setupClient(
  replies: Reply[],
  configOverrides: Partial<ApiFootballClientConfig> = {},
) {
  const ledger = new MemoryLedger();
  const log = new MemoryLog();
  const cache = new MemoryCache();
  const limiter = new CountingLimiter();
  const requests: Array<{ url: string; headers: Record<string, string> }> = [];
  const slept: number[] = [];
  let now = 1_000_000;
  const runtime: IngestionRuntime = {
    nowMs: () => now,
    random: () => 0.5,
    sleep: async (ms) => {
      slept.push(ms);
      now += ms;
    },
    fetch: async (input, init) => {
      requests.push({
        url: input instanceof URL ? input.href : typeof input === 'string' ? input : input.url,
        headers: init?.headers as Record<string, string>,
      });
      now += 25;
      const reply = replies.shift();
      if (!reply) throw new Error('respuesta no programada');
      if (reply instanceof Error) throw reply;
      return new Response(reply.body === undefined ? null : JSON.stringify(reply.body), {
        status: reply.status,
        headers: reply.headers,
      });
    },
  };
  const config: ApiFootballClientConfig = {
    provider: 'api-football',
    apiKey: 'clave-de-prueba',
    baseUrl: 'https://v3.football.api-sports.io/',
    timeoutMs: 10_000,
    maxAttempts: 3,
    backoff: { baseMs: 1_000, maxMs: 8_000 },
    breaker: { failureThreshold: 5, openMs: 60_000 },
    ...configOverrides,
  };
  const client = new ApiFootballClient(config, ledger, log, cache, limiter, runtime);
  return { client, ledger, log, cache, limiter, requests, slept };
}
