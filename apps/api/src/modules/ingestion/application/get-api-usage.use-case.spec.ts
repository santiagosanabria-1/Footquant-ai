import { apiUsageSchema } from '@footquant/validation';
import { describe, expect, it } from 'vitest';
import type { QuotaLedger } from './ports/quota-ledger.port.js';
import type { ApiUsageReadRepository } from './ports/api-usage.read-repository.port.js';
import { GetApiUsageUseCase } from './get-api-usage.use-case.js';

const now = new Date('2026-12-04T15:00:00.000Z');

const ledger: QuotaLedger = {
  reserve: () => Promise.reject(new Error('no se usa')),
  reconcile: () => Promise.reject(new Error('no se usa')),
  snapshot: async () => ({ provider: 'api-football', day: new Date('2026-12-04T00:00:00.000Z'), used: 80, limit: 100, reserved: 15 }),
};

function repository(overrides: Partial<ApiUsageReadRepository> = {}): ApiUsageReadRepository & { since: Date[] } {
  const since: Date[] = [];
  return {
    since,
    dailyHistory: async () => [{ day: new Date('2026-12-04T00:00:00.000Z'), used: 80, limit: 100 }],
    requestLogGroups: async (_provider, from) => {
      since.push(from);
      return [
        { endpoint: '/fixtures', fromCache: false, failed: false, count: 5, quotaCost: 5 },
        { endpoint: '/fixtures', fromCache: false, failed: true, count: 2, quotaCost: 2 },
        { endpoint: '/fixtures', fromCache: true, failed: false, count: 4, quotaCost: 0 },
        { endpoint: '/status', fromCache: false, failed: false, count: 3, quotaCost: 0 },
      ];
    },
    recentRuns: async () => [
      {
        id: '01936f6e-0000-7000-8000-000000000001',
        kind: 'standings',
        status: 'succeeded',
        startedAt: now,
        finishedAt: null,
        requestsUsed: 1,
        recordsUpserted: 20,
        error: null,
      },
    ],
    ...overrides,
  };
}

const context = { provider: 'api-football', apiKeyConfigured: false, syncEnabled: false, circuitState: () => 'closed' as const };

describe('GetApiUsageUseCase', () => {
  it('resume cuota, últimas 24 h por endpoint y ejecuciones, con el contrato compartido', async () => {
    const repo = repository();
    const usage = await new GetApiUsageUseCase(ledger, repo, context, { now: () => now }).execute();
    expect(apiUsageSchema.parse(usage)).toEqual(usage);
    expect(repo.since[0]?.toISOString()).toBe('2026-12-03T15:00:00.000Z');
    expect(usage.quota).toEqual({ day: '2026-12-04', used: 80, limit: 100, reserved: 15, remainingNormal: 5, remainingHigh: 20 });
    expect(usage.last24h).toMatchObject({ attempts: 10, cacheHits: 4, errors: 2, quotaCost: 7 });
    expect(usage.last24h.byEndpoint.map((e) => e.endpoint)).toEqual(['/fixtures', '/status']);
    expect(usage.last24h.byEndpoint[0]).toEqual({ endpoint: '/fixtures', attempts: 7, cacheHits: 4, errors: 2, quotaCost: 7 });
    expect(usage.recentRuns[0]).toMatchObject({ kind: 'standings', finishedAt: null });
  });

  it('sin actividad devuelve ceros, no datos inventados', async () => {
    const usage = await new GetApiUsageUseCase(
      ledger,
      repository({ dailyHistory: async () => [], requestLogGroups: async () => [], recentRuns: async () => [] }),
      context,
      { now: () => now },
    ).execute();
    expect(usage.last24h).toEqual({ attempts: 0, cacheHits: 0, errors: 0, quotaCost: 0, byEndpoint: [] });
    expect(usage.history).toEqual([]);
    expect(usage.recentRuns).toEqual([]);
  });
});
