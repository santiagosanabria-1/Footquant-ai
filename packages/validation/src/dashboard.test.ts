import { describe, expect, it } from 'vitest';
import { dashboardOverviewSchema } from './dashboard.js';

const fixture = {
  id: '01936f6e-0000-7000-8000-000000000001',
  kickoffAt: '2026-12-05T01:00:00.000Z',
  statusCode: 'NS',
  round: 'Jornada sintética',
  competition: { id: '01936f6e-0000-7000-8000-000000000002', name: 'Liga Sintética' },
  home: { id: '01936f6e-0000-7000-8000-000000000003', name: 'Atlético Demo' },
  away: { id: '01936f6e-0000-7000-8000-000000000004', name: 'Real Ejemplo' },
  score: null,
  dataKind: 'synthetic',
};

describe('dashboardOverviewSchema', () => {
  it('acepta un resumen válido', () => {
    const result = dashboardOverviewSchema.safeParse({
      generatedAt: '2026-12-04T15:00:00.000Z',
      windowDays: 7,
      totals: { competitions: 1, teams: 4, fixtures: 4 },
      upcoming: [fixture],
      recent: [],
      containsSynthetic: true,
    });
    expect(result.success).toBe(true);
  });

  it('rechaza marcadores negativos y tipos de dato desconocidos', () => {
    const bad = { ...fixture, score: { home: -1, away: 0 }, dataKind: 'guess' };
    const result = dashboardOverviewSchema.safeParse({
      generatedAt: '2026-12-04T15:00:00.000Z',
      windowDays: 7,
      totals: { competitions: 0, teams: 0, fixtures: 0 },
      upcoming: [bad],
      recent: [],
      containsSynthetic: false,
    });
    expect(result.success).toBe(false);
  });
});
