import { describe, expect, it } from 'vitest';
import type { FixtureSummary } from '../domain/fixture-summary.js';
import { GetDashboardOverviewUseCase } from './get-dashboard-overview.use-case.js';
import type { FixtureReadRepository, FixtureWindowQuery } from './ports/fixture-read.repository.port.js';

const now = new Date('2026-12-04T15:00:00.000Z');

function fixture(overrides: Partial<FixtureSummary>): FixtureSummary {
  return {
    id: '01936f6e-0000-7000-8000-000000000001',
    kickoffAt: now,
    statusCode: 'NS',
    round: null,
    competition: { id: '01936f6e-0000-7000-8000-000000000002', name: 'Liga' },
    home: { id: '01936f6e-0000-7000-8000-000000000003', name: 'Local' },
    away: { id: '01936f6e-0000-7000-8000-000000000004', name: 'Visitante' },
    homeGoals: null,
    awayGoals: null,
    isSynthetic: false,
    ...overrides,
  };
}

class FakeRepository implements FixtureReadRepository {
  readonly queries: FixtureWindowQuery[] = [];
  constructor(private readonly rows: { upcoming: FixtureSummary[]; recent: FixtureSummary[] }) {}
  async listByKickoffWindow(query: FixtureWindowQuery): Promise<FixtureSummary[]> {
    this.queries.push(query);
    return query.order === 'asc' ? this.rows.upcoming : this.rows.recent;
  }
  async countCatalog() {
    return { competitions: 1, teams: 2, fixtures: 3 };
  }
}

describe('GetDashboardOverviewUseCase', () => {
  it('consulta ventanas de 7 días alrededor de ahora', async () => {
    const repo = new FakeRepository({ upcoming: [], recent: [] });
    await new GetDashboardOverviewUseCase(repo, { now: () => now }).execute();
    const [upcoming, recent] = repo.queries;
    expect(upcoming).toMatchObject({ from: now, order: 'asc', withScoreOnly: false });
    expect(upcoming?.to.toISOString()).toBe('2026-12-11T15:00:00.000Z');
    expect(recent).toMatchObject({ to: now, order: 'desc', withScoreOnly: true });
  });

  it('marca la procedencia y avisa si hay datos sintéticos', async () => {
    const repo = new FakeRepository({
      upcoming: [fixture({ isSynthetic: true })],
      recent: [fixture({ homeGoals: 2, awayGoals: 0 })],
    });
    const overview = await new GetDashboardOverviewUseCase(repo, { now: () => now }).execute();
    expect(overview.containsSynthetic).toBe(true);
    expect(overview.upcoming[0]?.dataKind).toBe('synthetic');
    expect(overview.recent[0]).toMatchObject({ dataKind: 'observed', score: { home: 2, away: 0 } });
  });

  it('sin filas devuelve listas vacías y sin aviso sintético', async () => {
    const overview = await new GetDashboardOverviewUseCase(
      new FakeRepository({ upcoming: [], recent: [] }),
      { now: () => now },
    ).execute();
    expect(overview).toMatchObject({ upcoming: [], recent: [], containsSynthetic: false });
  });
});
