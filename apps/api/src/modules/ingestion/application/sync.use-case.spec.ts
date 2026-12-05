import { describe, expect, it } from 'vitest';
import { InvalidResponseError, QuotaExhaustedError } from '../domain/errors.js';
import type {
  ProviderCompetition,
  ProviderFixture,
  ProviderFixtureDetails,
  ProviderList,
  ProviderStandingTable,
} from '../domain/provider-models.js';
import type { SyncKind, SyncRunResult } from '../domain/sync.js';
import type { FixtureQuery, FootballDataProvider } from './ports/football-data-provider.port.js';
import type { QuotaLedger } from './ports/quota-ledger.port.js';
import type {
  SyncCatalogRepository,
  TrackedCompetitionRef,
} from './ports/sync-catalog.repository.port.js';
import type { SyncRunRecorder } from './ports/sync-run.recorder.port.js';
import { SyncUseCase } from './sync.use-case.js';

// Modelos sintéticos mínimos: ningún dato de este archivo procede de la fuente real.
const now = new Date('2026-12-04T15:00:00.000Z');

function fixture(externalId: string, competitionExtId = '9001'): ProviderFixture {
  const pair = { home: null, away: null };
  return {
    externalId,
    competitionExtId,
    season: 2026,
    round: null,
    kickoffAt: now,
    statusCode: 'FT',
    statusElapsed: 90,
    referee: null,
    venue: null,
    home: { externalId: '1', name: 'Sintético A', logoUrl: null },
    away: { externalId: '2', name: 'Sintético B', logoUrl: null },
    goals: pair,
    score: { halftime: pair, fulltime: pair, extratime: pair, penalty: pair },
  };
}

const list = <T>(items: T[], rejected = 0): ProviderList<T> => ({
  items,
  rejected: Array.from({ length: rejected }, (_, index) => ({ index, issues: ['x'] })),
});

class FakeLedger implements QuotaLedger {
  used = 0;
  reconciled: Array<{ used: number; limit: number }> = [];
  async reserve() {
    this.used += 1;
    return this.snapshot();
  }
  async reconcile(observed: { used: number; limit: number }) {
    this.reconciled.push(observed);
    return this.snapshot();
  }
  async snapshot() {
    return { provider: 'p', day: now, used: this.used, limit: 100, reserved: 15 };
  }
}

class FakeProvider implements FootballDataProvider {
  readonly id = 'fake';
  calls: string[] = [];
  error: Error | null = null;
  fixtures: ProviderList<ProviderFixture> = list([]);
  constructor(private readonly ledger: FakeLedger) {}
  private spend(call: string) {
    this.calls.push(call);
    if (this.error) throw this.error;
    this.ledger.used += 1;
  }
  async getAccountStatus() {
    this.calls.push('status');
    return {
      plan: 'Free',
      subscriptionEndsAt: null,
      active: true,
      requestsToday: 40,
      dailyLimit: 100,
    };
  }
  async listCompetitions(query: { competitionExtId?: string }) {
    this.spend(`leagues:${query.competitionExtId}`);
    const competition: ProviderCompetition = {
      externalId: query.competitionExtId ?? '0',
      name: 'Liga Sintética',
      type: 'league',
      logoUrl: null,
      country: null,
      seasons: [{ year: 2026, startsOn: null, endsOn: null, isCurrent: true, coverage: null }],
    };
    return list([competition]);
  }
  async listFixtures(query: FixtureQuery) {
    this.spend(
      query.kind === 'season'
        ? `fixtures:${query.competitionExtId}:${query.season}`
        : `fixtures:${query.date}`,
    );
    return this.fixtures;
  }
  async getFixtureDetails(ids: readonly string[]) {
    this.spend(`details:${ids.join('-')}`);
    return list(
      ids.map((id): ProviderFixtureDetails => ({
        fixture: fixture(id),
        teamStats: [],
        events: [],
        lineups: [],
        playerStats: [],
      })),
    );
  }
  async getStandings(query: { competitionExtId: string }): Promise<ProviderStandingTable[]> {
    this.spend(`standings:${query.competitionExtId}`);
    return [{ group: '', rows: [] }];
  }
}

class FakeCatalog implements SyncCatalogRepository {
  tracked: TrackedCompetitionRef[] = [
    {
      competitionId: 'c1',
      externalId: '9001',
      name: 'Liga Sintética',
      currentSeason: { id: 's1', year: 2026 },
    },
  ];
  needingDetails: string[] = [];
  upsertedFixtures: ProviderFixture[] = [];
  tracks: Array<[string, string]> = [];
  async listTracked() {
    return this.tracked;
  }
  async upsertCompetition() {
    return { competitionId: 'c1', records: 2 };
  }
  async track(org: string, competitionId: string) {
    this.tracks.push([org, competitionId]);
  }
  async upsertFixtures(fixtures: readonly ProviderFixture[]) {
    this.upsertedFixtures.push(...fixtures);
    return { upserted: fixtures.length, skipped: 0 };
  }
  async listFixturesNeedingDetails(query: { limit: number }) {
    return this.needingDetails.slice(0, query.limit);
  }
  async saveFixtureDetails() {
    return 3;
  }
  async saveStandings() {
    return 20;
  }
}

class FakeRecorder implements SyncRunRecorder {
  runs: Array<{ kind: SyncKind; result?: SyncRunResult }> = [];
  async start(kind: SyncKind) {
    this.runs.push({ kind });
    return String(this.runs.length);
  }
  async finish(runId: string, result: SyncRunResult) {
    const run = this.runs[Number(runId) - 1];
    if (run) run.result = result;
  }
}

function setup() {
  const ledger = new FakeLedger();
  const provider = new FakeProvider(ledger);
  const catalog = new FakeCatalog();
  const recorder = new FakeRecorder();
  const useCase = new SyncUseCase(provider, catalog, recorder, ledger, { now: () => now });
  return { ledger, provider, catalog, recorder, useCase };
}

describe('SyncUseCase', () => {
  it('quota-reconcile ajusta el contador con /status (sin cuota)', async () => {
    const t = setup();
    const result = await t.useCase.run('quota-reconcile');
    expect(t.ledger.reconciled).toEqual([{ used: 40, limit: 100 }]);
    expect(result).toMatchObject({ status: 'succeeded', requestsUsed: 0 });
  });

  it('season-fixtures pide la temporada actual de cada competición seguida', async () => {
    const t = setup();
    t.provider.fixtures = list([fixture('10'), fixture('11')]);
    const result = await t.useCase.run('season-fixtures');
    expect(t.provider.calls).toEqual(['fixtures:9001:2026']);
    expect(result).toEqual({
      status: 'succeeded',
      requestsUsed: 1,
      recordsUpserted: 2,
      error: null,
    });
    expect(t.recorder.runs[0]).toMatchObject({
      kind: 'season-fixtures',
      result: { status: 'succeeded' },
    });
  });

  it('season-fixtures sin temporada actual lo reporta como parcial sin gastar cuota', async () => {
    const t = setup();
    t.catalog.tracked = [
      { competitionId: 'c1', externalId: '9001', name: 'Liga Sintética', currentSeason: null },
    ];
    const result = await t.useCase.run('season-fixtures');
    expect(t.provider.calls).toEqual([]);
    expect(result.status).toBe('partial');
    expect(result.error).toContain('sin temporada actual');
  });

  it('day-fixtures usa el día UTC y solo guarda competiciones seguidas', async () => {
    const t = setup();
    t.provider.fixtures = list([fixture('10'), fixture('20', '5555')]);
    await t.useCase.run('day-fixtures');
    expect(t.provider.calls).toEqual(['fixtures:2026-12-04']);
    expect(t.catalog.upsertedFixtures.map((f) => f.externalId)).toEqual(['10']);
  });

  it('day-fixtures sin competiciones seguidas no llama al proveedor', async () => {
    const t = setup();
    t.catalog.tracked = [];
    await t.useCase.run('day-fixtures');
    expect(t.provider.calls).toEqual([]);
  });

  it('fixture-details pide el detalle en lotes de 20 y acota los lotes por ejecución', async () => {
    const t = setup();
    t.catalog.needingDetails = Array.from({ length: 45 }, (_, i) => String(i + 1));
    const result = await t.useCase.run('fixture-details');
    expect(t.provider.calls).toHaveLength(2);
    expect(t.provider.calls[0]).toBe(
      `details:${Array.from({ length: 20 }, (_, i) => i + 1).join('-')}`,
    );
    expect(result).toMatchObject({ requestsUsed: 2, recordsUpserted: 40 * 3 });
  });

  it('elementos fuera de contrato dejan la ejecución como parcial', async () => {
    const t = setup();
    t.provider.fixtures = list([fixture('10')], 2);
    const result = await t.useCase.run('season-fixtures');
    expect(result.status).toBe('partial');
    expect(result.error).toContain('2 elementos fuera de contrato');
  });

  it('cuota agotada → skipped_quota (no es un fallo)', async () => {
    const t = setup();
    t.provider.error = new QuotaExhaustedError('normal', await t.ledger.snapshot());
    const result = await t.useCase.run('standings');
    expect(result.status).toBe('skipped_quota');
  });

  it('otros errores → failed con el mensaje, y la ejecución queda registrada', async () => {
    const t = setup();
    t.provider.error = new InvalidResponseError('invalid_envelope');
    const result = await t.useCase.run('standings');
    expect(result.status).toBe('failed');
    expect(result.error).toContain('InvalidResponseError');
    expect(t.recorder.runs[0]?.result?.status).toBe('failed');
  });

  it('trackCompetition guarda la competición y la sigue para la organización', async () => {
    const t = setup();
    await expect(t.useCase.trackCompetition('9001', 'personal')).resolves.toEqual({
      competitionId: 'c1',
      name: 'Liga Sintética',
    });
    expect(t.catalog.tracks).toEqual([['personal', 'c1']]);
  });
});
