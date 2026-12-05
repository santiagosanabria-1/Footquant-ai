import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Env } from '../src/config/env.js';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service.js';
import type {
  ProviderCompetition,
  ProviderFixture,
  ProviderFixtureDetails,
  ProviderStandingTable,
} from '../src/modules/ingestion/domain/provider-models.js';
import { PrismaSyncCatalogRepository } from '../src/modules/ingestion/infrastructure/persistence/prisma-sync-catalog.repository.js';
import { PrismaSyncRunRecorder } from '../src/modules/ingestion/infrastructure/persistence/prisma-sync-run.recorder.js';

/**
 * Integración con PostgreSQL real. Modelos sintéticos bajo un proveedor ficticio único
 * (`test-…`) que se borra al terminar; la organización `personal` la crea el seed.
 */
const databaseUrl = process.env.DATABASE_URL;
const fetchedAt = new Date('2026-12-04T15:00:00.000Z');

describe.skipIf(!databaseUrl)('Catálogo de sincronización en PostgreSQL (e2e)', () => {
  const provider = `test-${randomUUID().slice(0, 8)}`;
  const referee = `Árbitro sintético ${provider}`;
  let prisma: PrismaService;
  let repo: PrismaSyncCatalogRepository;
  const runIds: string[] = [];

  const pair = (home: number | null, away: number | null) => ({ home, away });
  const competition: ProviderCompetition = {
    externalId: '9001',
    name: 'Liga Sintética',
    type: 'league',
    logoUrl: null,
    country: { name: `Paislandia ${provider}`, code: 'PL', flagUrl: null },
    seasons: [
      {
        year: 2025,
        startsOn: '2025-08-01',
        endsOn: '2026-05-30',
        isCurrent: false,
        coverage: null,
      },
      {
        year: 2026,
        startsOn: '2026-08-01',
        endsOn: null,
        isCurrent: true,
        coverage: { standings: true },
      },
    ],
  };
  const finished: ProviderFixture = {
    externalId: '700002',
    competitionExtId: '9001',
    season: 2026,
    round: 'Regular Season - 13',
    kickoffAt: new Date('2026-12-03T18:30:00.000Z'),
    statusCode: 'FT',
    statusElapsed: 90,
    referee,
    venue: { externalId: '502', name: 'Estadio Sintético', city: null },
    home: { externalId: '802', name: 'Sintético B', logoUrl: null },
    away: { externalId: '803', name: 'Sintético C', logoUrl: null },
    goals: pair(2, 1),
    score: {
      halftime: pair(1, 1),
      fulltime: pair(2, 1),
      extratime: pair(null, null),
      penalty: pair(null, null),
    },
  };
  const details: ProviderFixtureDetails = {
    fixture: finished,
    teamStats: [
      { teamExtId: '802', key: 'Ball Possession', valueNumeric: 58, valueText: '58%' },
      { teamExtId: '803', key: 'Ball Possession', valueNumeric: 42, valueText: '42%' },
    ],
    events: [
      {
        teamExtId: '802',
        minute: 45,
        extraMinute: 2,
        type: 'Goal',
        detail: 'Normal Goal',
        comments: null,
        player: { externalId: '9101', name: 'Jugador Sintético 1' },
        assist: { externalId: null, name: null },
      },
    ],
    lineups: [
      {
        teamExtId: '802',
        formation: '4-3-3',
        coachName: 'Entrenador Sintético',
        players: [
          {
            player: { externalId: '9101', name: 'Jugador Sintético 1' },
            isStarter: true,
            shirtNumber: 9,
            position: 'F',
            grid: '4:2',
          },
          // Sin nombre ni registro previo: no se crea.
          {
            player: { externalId: '9199', name: null },
            isStarter: false,
            shirtNumber: null,
            position: null,
            grid: null,
          },
        ],
      },
    ],
    playerStats: [
      {
        teamExtId: '802',
        player: { externalId: '9101', name: 'Jugador Sintético 1' },
        raw: [{ games: {} }],
      },
    ],
  };
  const standings: ProviderStandingTable[] = [
    {
      group: 'Grupo A',
      rows: [
        {
          rank: 1,
          team: { externalId: '802', name: 'Sintético B', logoUrl: null },
          points: 30,
          goalsDiff: 12,
          form: 'WWDLW',
          description: null,
          all: { played: 13, win: 9, draw: 3, lose: 1, goalsFor: 25, goalsAgainst: 13 },
        },
      ],
    },
  ];

  beforeAll(() => {
    prisma = new PrismaService({ DATABASE_URL: databaseUrl } as Env);
    repo = new PrismaSyncCatalogRepository(prisma, provider);
  });

  afterAll(async () => {
    await prisma.syncRun.deleteMany({ where: { id: { in: runIds } } });
    await prisma.competition.deleteMany({ where: { provider } });
    await prisma.team.deleteMany({ where: { provider } });
    await prisma.player.deleteMany({ where: { provider } });
    await prisma.venue.deleteMany({ where: { provider } });
    await prisma.country.deleteMany({ where: { provider } });
    await prisma.referee.deleteMany({ where: { name: referee } });
    await prisma.$disconnect();
  });

  it('upsert de competición con país y temporadas; seguirla la hace visible', async () => {
    const { competitionId, records } = await repo.upsertCompetition(competition, fetchedAt);
    expect(records).toBe(3);
    // Idempotente: repetir no duplica.
    expect((await repo.upsertCompetition(competition, fetchedAt)).competitionId).toBe(
      competitionId,
    );
    expect(await repo.listTracked()).toEqual([]);
    await repo.track('personal', competitionId);
    const [tracked] = await repo.listTracked();
    expect(tracked).toMatchObject({ externalId: '9001', currentSeason: { year: 2026 } });
    const season = await prisma.season.findFirst({ where: { competitionId, year: 2026 } });
    expect(season?.providerCoverage).toEqual({ standings: true });
    expect(season?.startsOn?.toISOString()).toBe('2026-08-01T00:00:00.000Z');
  });

  it('upsert de partidos: los de competiciones desconocidas se omiten', async () => {
    const unknown = { ...finished, externalId: '799999', competitionExtId: '5555' };
    expect(await repo.upsertFixtures([finished, unknown], fetchedAt)).toEqual({
      upserted: 1,
      skipped: 1,
    });
    expect(await repo.upsertFixtures([finished], fetchedAt)).toEqual({ upserted: 1, skipped: 0 });
    const row = await prisma.fixture.findFirst({
      where: { provider, externalId: '700002' },
      include: { referee: true, venue: true },
    });
    expect(row).toMatchObject({
      statusCode: 'FT',
      homeGoals: 2,
      awayGoals: 1,
      htHomeGoals: 1,
      isSynthetic: false,
    });
    expect(row?.referee?.name).toBe(referee);
    expect(row?.venue?.name).toBe('Estadio Sintético');
  });

  it('detalle: pendiente antes, guardado e idempotente después', async () => {
    const window = { from: new Date('2026-12-01T00:00:00.000Z'), to: fetchedAt, limit: 40 };
    expect(await repo.listFixturesNeedingDetails(window)).toEqual(['700002']);
    const first = await repo.saveFixtureDetails(details, fetchedAt);
    // 2 stats + 1 evento + 1 alineación + 1 jugador de alineación + 1 stat de jugador.
    expect(first).toBe(6);
    expect(await repo.saveFixtureDetails(details, fetchedAt)).toBe(first);
    expect(await repo.listFixturesNeedingDetails(window)).toEqual([]);
    expect(await prisma.player.count({ where: { provider } })).toBe(1);
    const stat = await prisma.fixtureTeamStat.findFirst({
      where: { fixture: { provider }, statKey: 'Ball Possession', valueText: '58%' },
    });
    expect(Number(stat?.valueNumeric)).toBe(58);
  });

  it('clasificación: un snapshot nuevo solo si el contenido cambia', async () => {
    const [tracked] = await repo.listTracked();
    const seasonId = tracked?.currentSeason?.id ?? '';
    expect(await repo.saveStandings(seasonId, standings, fetchedAt)).toBe(1);
    expect(await repo.saveStandings(seasonId, standings, fetchedAt)).toBe(0);
    expect(await prisma.standingSnapshot.count({ where: { seasonId } })).toBe(1);
  });

  it('registro de ejecuciones en sync_run', async () => {
    const recorder = new PrismaSyncRunRecorder(prisma, { now: () => fetchedAt });
    const runId = await recorder.start('standings');
    runIds.push(runId);
    await recorder.finish(runId, {
      status: 'partial',
      requestsUsed: 2,
      recordsUpserted: 7,
      error: 'aviso',
    });
    const run = await prisma.syncRun.findUnique({
      where: { id: runId },
      include: { syncJob: true },
    });
    expect(run).toMatchObject({
      status: 'partial',
      requestsUsed: 2,
      recordsUpserted: 7,
      error: 'aviso',
    });
    expect(run?.syncJob.kind).toBe('standings');
  });
});
