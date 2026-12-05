import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { setupClient } from '../../../../../test/support/api-football-harness.js';
import { InvalidResponseError } from '../../domain/errors.js';
import { ApiFootballProvider, statValue } from './api-football.provider.js';

/**
 * Contract tests: respuestas sintéticas (`*.synthetic.json`, `"_synthetic": true`) con la
 * forma verificada en la documentación oficial, servidas por un `fetch` simulado.
 */
function fixture(name: string): unknown {
  const body: unknown = JSON.parse(
    readFileSync(new URL(`./__fixtures__/${name}.synthetic.json`, import.meta.url), 'utf8'),
  );
  expect(body).toMatchObject({ _synthetic: true });
  return body;
}

function provider(...bodies: unknown[]) {
  const harness = setupClient(bodies.map((body) => ({ status: 200, body })));
  return { ...harness, provider: new ApiFootballProvider(harness.client) };
}

describe('ApiFootballProvider (contract)', () => {
  it('/status: plan y cuota sin consumir cuota ni conservar datos personales', async () => {
    const t = provider(fixture('status'));
    const status = await t.provider.getAccountStatus();
    expect(status).toEqual({
      plan: 'Free',
      subscriptionEndsAt: new Date('2027-12-04T00:00:00.000Z'),
      active: true,
      requestsToday: 12,
      dailyLimit: 100,
    });
    expect(JSON.stringify(status)).not.toContain('example.invalid');
    expect(t.ledger.used).toBe(0);
    expect(t.requests[0]?.url).toBe('https://v3.football.api-sports.io/status');
  });

  it('/leagues: competición, temporadas y cobertura; los elementos inválidos se reportan', async () => {
    const t = provider(fixture('leagues'));
    const result = await t.provider.listCompetitions({ competitionExtId: '9001' });
    expect(t.requests[0]?.url).toBe('https://v3.football.api-sports.io/leagues?id=9001');
    expect(result.items).toHaveLength(1);
    expect(result.rejected).toHaveLength(1);
    expect(result.rejected[0]?.index).toBe(1);
    const [league] = result.items;
    expect(league).toMatchObject({
      externalId: '9001',
      name: 'Liga Sintética',
      type: 'league',
      country: { name: 'Paislandia', code: 'PL', flagUrl: null },
    });
    expect(league?.seasons[0]).toMatchObject({
      year: 2026,
      startsOn: '2026-08-01',
      endsOn: '2027-05-30',
      isCurrent: true,
    });
    expect(league?.seasons[0]?.coverage).toMatchObject({ standings: true, odds: false });
    expect(league?.seasons[1]).toMatchObject({ endsOn: null, coverage: null });
  });

  it('/fixtures por temporada: kickoff desde timestamp (UTC), estado y marcadores', async () => {
    const t = provider(fixture('fixtures-season'));
    const { items, rejected } = await t.provider.listFixtures({
      kind: 'season',
      competitionExtId: '9001',
      season: 2026,
    });
    expect(t.requests[0]?.url).toBe(
      'https://v3.football.api-sports.io/fixtures?league=9001&season=2026',
    );
    expect(rejected).toEqual([]);
    expect(items[0]).toMatchObject({
      externalId: '700001',
      competitionExtId: '9001',
      season: 2026,
      round: 'Regular Season - 14',
      kickoffAt: new Date('2026-12-05T20:00:00.000Z'),
      statusCode: 'NS',
      statusElapsed: null,
      referee: 'Árbitro Sintético, Paislandia',
      venue: { externalId: '501', name: 'Estadio Sintético', city: 'Ciudad Ficticia' },
      home: { externalId: '801' },
      away: { externalId: '802' },
      goals: { home: null, away: null },
    });
    expect(items[1]).toMatchObject({
      statusCode: 'PEN',
      referee: null,
      venue: null,
      score: { halftime: { home: 0, away: 1 }, penalty: { home: 4, away: 3 } },
    });
  });

  it('/fixtures por fecha usa solo `date` (sin `timezone`)', async () => {
    const t = provider(fixture('fixtures-season'));
    await t.provider.listFixtures({ kind: 'date', date: '2026-12-05' });
    expect(t.requests[0]?.url).toBe('https://v3.football.api-sports.io/fixtures?date=2026-12-05');
    await expect(t.provider.listFixtures({ kind: 'date', date: '05/12/2026' })).rejects.toThrow(
      RangeError,
    );
  });

  it('/fixtures?ids: detalle en lote (eventos, alineaciones, estadísticas, jugadores)', async () => {
    const t = provider(fixture('fixtures-details'));
    const { items } = await t.provider.getFixtureDetails(['700002']);
    expect(t.requests[0]?.url).toBe('https://v3.football.api-sports.io/fixtures?ids=700002');
    const detail = items[0];
    expect(detail?.fixture).toMatchObject({
      externalId: '700002',
      statusCode: 'FT',
      goals: { home: 2, away: 1 },
    });
    expect(detail?.events).toEqual([
      expect.objectContaining({
        minute: 45,
        extraMinute: 2,
        type: 'Goal',
        teamExtId: '802',
        player: { externalId: '9101', name: 'Jugador Sintético 1' },
        assist: { externalId: null, name: null },
      }),
      expect.objectContaining({
        type: 'subst',
        assist: { externalId: '9202', name: 'Jugador Sintético 3' },
      }),
    ]);
    expect(detail?.lineups[0]).toMatchObject({
      teamExtId: '802',
      formation: '4-3-3',
      coachName: 'Entrenador Sintético',
    });
    expect(detail?.lineups[0]?.players).toEqual([
      expect.objectContaining({ isStarter: true, shirtNumber: 9, position: 'F', grid: '4:2' }),
      expect.objectContaining({ isStarter: false, grid: null }),
    ]);
    expect(detail?.teamStats).toEqual([
      { teamExtId: '802', key: 'Shots on Goal', valueNumeric: 6, valueText: null },
      { teamExtId: '802', key: 'Ball Possession', valueNumeric: 58, valueText: '58%' },
      { teamExtId: '802', key: 'Yellow Cards', valueNumeric: null, valueText: null },
    ]);
    expect(detail?.playerStats[0]).toMatchObject({
      teamExtId: '802',
      player: { externalId: '9101' },
    });
  });

  it('el detalle ordena y deduplica ids y respeta el máximo de 20', async () => {
    const t = provider(fixture('fixtures-details'));
    await t.provider.getFixtureDetails(['30', '4', '30']);
    expect(t.requests[0]?.url).toBe('https://v3.football.api-sports.io/fixtures?ids=4-30');
    const ids = Array.from({ length: 21 }, (_, i) => String(i + 1));
    await expect(t.provider.getFixtureDetails(ids)).rejects.toThrow(RangeError);
    await expect(t.provider.getFixtureDetails(['1; DROP'])).rejects.toThrow(RangeError);
    expect(await t.provider.getFixtureDetails([])).toEqual({ items: [], rejected: [] });
  });

  it('/standings: una tabla por grupo', async () => {
    const t = provider(fixture('standings'));
    const tables = await t.provider.getStandings({ competitionExtId: '9001', season: 2026 });
    expect(tables.map((table) => table.group)).toEqual(['Grupo A', 'Grupo B']);
    expect(tables[0]?.rows[0]).toEqual({
      rank: 1,
      team: { externalId: '802', name: 'Equipo Sintético B', logoUrl: null },
      points: 30,
      goalsDiff: 12,
      form: 'WWDLW',
      description: 'Clasificación sintética',
      all: { played: 13, win: 9, draw: 3, lose: 1, goalsFor: 25, goalsAgainst: 13 },
    });
  });

  it('/standings con una fila fuera de contrato se rechaza entera', async () => {
    const body = fixture('standings') as {
      response: Array<{ league: { standings: Array<Array<Record<string, unknown>>> } }>;
    };
    const row = body.response[0]?.league.standings[0]?.[0];
    if (row) row.points = 'treinta';
    const t = provider(body);
    await expect(
      t.provider.getStandings({ competitionExtId: '9001', season: 2026 }),
    ).rejects.toBeInstanceOf(InvalidResponseError);
  });

  it('una respuesta paginada inesperada no se trunca en silencio', async () => {
    const body = { ...(fixture('fixtures-season') as object), paging: { current: 1, total: 3 } };
    const t = provider(body);
    await expect(
      t.provider.listFixtures({ kind: 'season', competitionExtId: '9001', season: 2026 }),
    ).rejects.toMatchObject({ reason: 'unexpected_paging' });
  });
});

describe('statValue', () => {
  it('normaliza número, porcentaje, texto y null', () => {
    expect(statValue(6)).toEqual({ numeric: 6, text: null });
    expect(statValue('32%')).toEqual({ numeric: 32, text: '32%' });
    expect(statValue('1.75')).toEqual({ numeric: 1.75, text: '1.75' });
    expect(statValue('n/a')).toEqual({ numeric: null, text: 'n/a' });
    expect(statValue(null)).toEqual({ numeric: null, text: null });
  });
});
