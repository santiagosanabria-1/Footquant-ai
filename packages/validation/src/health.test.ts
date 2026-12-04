import { describe, expect, it } from 'vitest';
import { readinessReportSchema } from './health.js';

describe('readinessReportSchema', () => {
  it('acepta el informe que produce la API', () => {
    const report = {
      status: 'degraded',
      checkedAt: '2026-12-04T15:00:00.000Z',
      components: {
        database: { status: 'up', latencyMs: 4 },
        redis: { status: 'down', latencyMs: 2000, message: 'Tiempo de espera agotado' },
      },
    };
    expect(readinessReportSchema.parse(report)).toEqual(report);
  });

  it('rechaza estados desconocidos', () => {
    expect(
      readinessReportSchema.safeParse({ status: 'maybe', checkedAt: 'x', components: {} }).success,
    ).toBe(false);
  });
});
