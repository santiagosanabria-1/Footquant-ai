import { describe, expect, it } from 'vitest';
import { apiUsageSchema } from './api-usage.js';

const valid = {
  generatedAt: '2026-12-04T15:00:00.000Z',
  provider: 'api-football',
  apiKeyConfigured: false,
  syncEnabled: false,
  circuit: 'closed',
  quota: { day: '2026-12-04', used: 12, limit: 100, reserved: 15, remainingNormal: 73, remainingHigh: 88 },
  history: [{ day: '2026-12-04', used: 12, limit: 100 }],
  last24h: {
    attempts: 3,
    cacheHits: 1,
    errors: 1,
    quotaCost: 2,
    byEndpoint: [{ endpoint: '/fixtures', attempts: 3, cacheHits: 1, errors: 1, quotaCost: 2 }],
  },
  recentRuns: [
    {
      id: '01936f6e-0000-7000-8000-000000000001',
      kind: 'standings',
      status: 'skipped_quota',
      startedAt: '2026-12-04T09:00:00.000Z',
      finishedAt: '2026-12-04T09:00:01.000Z',
      requestsUsed: 0,
      recordsUpserted: 0,
      error: 'QuotaExhaustedError',
    },
  ],
};

describe('apiUsageSchema', () => {
  it('acepta un informe de consumo válido', () => {
    expect(apiUsageSchema.safeParse(valid).success).toBe(true);
  });

  it('rechaza contadores negativos, días inválidos y estados desconocidos', () => {
    expect(apiUsageSchema.safeParse({ ...valid, quota: { ...valid.quota, used: -1 } }).success).toBe(false);
    expect(apiUsageSchema.safeParse({ ...valid, history: [{ day: '2026-02-30', used: 1, limit: 100 }] }).success).toBe(false);
    expect(
      apiUsageSchema.safeParse({ ...valid, recentRuns: [{ ...valid.recentRuns[0], status: 'unknown' }] }).success,
    ).toBe(false);
  });
});
