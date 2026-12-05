import { Injectable } from '@nestjs/common';
import type { z } from 'zod';
import {
  MAX_FIXTURE_DETAIL_IDS,
  type FixtureQuery,
  type FootballDataProvider,
  type ProviderCallOptions,
} from '../../application/ports/football-data-provider.port.js';
import type { RequestParams } from '../../application/request-key.js';
import { InvalidResponseError } from '../../domain/errors.js';
import type {
  ProviderAccountStatus,
  ProviderCompetition,
  ProviderCompetitionType,
  ProviderFixture,
  ProviderFixtureDetails,
  ProviderFixtureEvent,
  ProviderFixturePlayerStat,
  ProviderLineup,
  ProviderLineupPlayer,
  ProviderList,
  ProviderPlayerRef,
  ProviderStandingTable,
  ProviderTeamStat,
  RejectedItem,
  ScorePair,
} from '../../domain/provider-models.js';
import { ApiFootballClient, type ProviderResult } from '../http/api-football.client.js';
import {
  fixtureDetailItemSchema,
  fixtureItemSchema,
  leagueItemSchema,
  looseArray,
  standingsResponseSchema,
  statusSchema,
} from './schemas.js';

/** TTL de caché por recurso (docs/API_INTEGRATION.md §4). */
const TTL = {
  leagues: 7 * 24 * 3600,
  seasonFixtures: 12 * 3600,
  dayFixtures: 15 * 60,
  fixtureDetails: 24 * 3600,
  standings: 6 * 3600,
} as const;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const EXT_ID_RE = /^\d+$/;

function toExtId(value: number): string {
  return String(value);
}

function nullable<T>(value: T | null | undefined): T | null {
  return value ?? null;
}

/** `"YYYY-MM-DD"` o null; descarta formatos inesperados en vez de inventar una fecha. */
function isoDay(value: string | null | undefined): string | null {
  return value && DATE_RE.test(value) ? value : null;
}

function pair(value: { home?: number | null; away?: number | null } | null | undefined): ScorePair {
  return { home: value?.home ?? null, away: value?.away ?? null };
}

function competitionType(value: string | null | undefined): ProviderCompetitionType {
  const normalized = value?.toLowerCase();
  return normalized === 'league' || normalized === 'cup' ? normalized : 'other';
}

function playerRef(
  value: { id?: number | null; name?: string | null } | null | undefined,
): ProviderPlayerRef {
  return {
    externalId: value?.id === null || value?.id === undefined ? null : toExtId(value.id),
    name: value?.name ?? null,
  };
}

/** `value` de estadísticas: número, texto con `%` o null (verificado). */
export function statValue(value: number | string | null): {
  numeric: number | null;
  text: string | null;
} {
  if (value === null) return { numeric: null, text: null };
  if (typeof value === 'number')
    return { numeric: Number.isFinite(value) ? value : null, text: null };
  const trimmed = value.trim();
  const match = /^(-?\d+(?:\.\d+)?)%?$/.exec(trimmed);
  return { numeric: match?.[1] ? Number(match[1]) : null, text: trimmed.slice(0, 64) };
}

function issues(error: z.ZodError): string[] {
  return error.issues.slice(0, 5).map((i) => `${i.path.join('.') || '(raíz)'}: ${i.message}`);
}

/** Valida cada elemento por separado: los inválidos se reportan en `rejected`. */
function parseEach<S extends z.ZodType, T>(
  items: readonly unknown[],
  schema: S,
  map: (item: z.infer<S>) => T,
): ProviderList<T> {
  const parsed: T[] = [];
  const rejected: RejectedItem[] = [];
  items.forEach((item, index) => {
    const result = schema.safeParse(item);
    if (result.success) parsed.push(map(result.data));
    else rejected.push({ index, issues: issues(result.error) });
  });
  return { items: parsed, rejected };
}

/** Estos endpoints se piden sin paginación: si la fuente pagina, es un cambio de contrato. */
function assertSinglePage(result: ProviderResult<unknown>, endpoint: string): void {
  if (result.paging && result.paging.total > 1) {
    throw new InvalidResponseError('unexpected_paging', [
      `${endpoint}: ${result.paging.total} páginas`,
    ]);
  }
}

function assertExtId(value: string, field: string): void {
  if (!EXT_ID_RE.test(value)) throw new RangeError(`${field} debe ser un id numérico de la fuente`);
}

function mapFixture(item: z.infer<typeof fixtureItemSchema>): ProviderFixture {
  const venue = item.fixture.venue;
  return {
    externalId: toExtId(item.fixture.id),
    competitionExtId: toExtId(item.league.id),
    season: item.league.season,
    round: nullable(item.league.round),
    // `timestamp` es UTC (unix s); no se usa el parámetro `timezone`.
    kickoffAt: new Date(item.fixture.timestamp * 1000),
    statusCode: item.fixture.status.short,
    statusElapsed: nullable(item.fixture.status.elapsed),
    referee: item.fixture.referee?.trim() || null,
    venue:
      venue?.id !== null && venue?.id !== undefined && venue.name
        ? { externalId: toExtId(venue.id), name: venue.name, city: nullable(venue.city) }
        : null,
    home: {
      externalId: toExtId(item.teams.home.id),
      name: item.teams.home.name,
      logoUrl: nullable(item.teams.home.logo),
    },
    away: {
      externalId: toExtId(item.teams.away.id),
      name: item.teams.away.name,
      logoUrl: nullable(item.teams.away.logo),
    },
    goals: pair(item.goals),
    score: {
      halftime: pair(item.score.halftime),
      fulltime: pair(item.score.fulltime),
      extratime: pair(item.score.extratime),
      penalty: pair(item.score.penalty),
    },
  };
}

function mapDetails(item: z.infer<typeof fixtureDetailItemSchema>): ProviderFixtureDetails {
  const teamStats: ProviderTeamStat[] = (item.statistics ?? []).flatMap((block) =>
    block.statistics.map((stat) => {
      const value = statValue(stat.value);
      return {
        teamExtId: toExtId(block.team.id),
        key: stat.type.slice(0, 64),
        valueNumeric: value.numeric,
        valueText: value.text,
      };
    }),
  );
  const events: ProviderFixtureEvent[] = (item.events ?? []).map((event) => ({
    teamExtId: event.team ? toExtId(event.team.id) : null,
    minute: event.time.elapsed,
    extraMinute: nullable(event.time.extra),
    type: event.type,
    detail: nullable(event.detail),
    comments: nullable(event.comments),
    player: playerRef(event.player),
    assist: playerRef(event.assist),
  }));
  const lineups: ProviderLineup[] = (item.lineups ?? []).map((lineup) => {
    const toPlayer =
      (isStarter: boolean) =>
      (entry: {
        player: {
          id?: number | null;
          name?: string | null;
          number?: number | null;
          pos?: string | null;
          grid?: string | null;
        };
      }): ProviderLineupPlayer => ({
        player: playerRef(entry.player),
        isStarter,
        shirtNumber: nullable(entry.player.number),
        position: nullable(entry.player.pos),
        grid: nullable(entry.player.grid),
      });
    return {
      teamExtId: toExtId(lineup.team.id),
      formation: nullable(lineup.formation),
      coachName: nullable(lineup.coach?.name),
      players: [
        ...(lineup.startXI ?? []).map(toPlayer(true)),
        ...(lineup.substitutes ?? []).map(toPlayer(false)),
      ],
    };
  });
  const playerStats: ProviderFixturePlayerStat[] = (item.players ?? []).flatMap((block) =>
    block.players.map((entry) => ({
      teamExtId: toExtId(block.team.id),
      player: playerRef(entry.player),
      raw: entry.statistics,
    })),
  );
  return { fixture: mapFixture(item), teamStats, events, lineups, playerStats };
}

/** Adaptador de API-Football detrás del puerto `FootballDataProvider`. */
@Injectable()
export class ApiFootballProvider implements FootballDataProvider {
  readonly id = 'api-football';

  constructor(private readonly client: ApiFootballClient) {}

  async getAccountStatus(): Promise<ProviderAccountStatus> {
    // `/status` no consume cuota; la respuesta trae datos personales de la cuenta que el
    // esquema descarta (solo se leen suscripción y peticiones).
    const { data } = await this.client.get({
      endpoint: '/status',
      params: {},
      schema: statusSchema,
      priority: 'high',
      cacheTtlSeconds: 0,
      quotaCost: 0,
    });
    const end = data.subscription.end ? new Date(data.subscription.end) : null;
    return {
      plan: nullable(data.subscription.plan),
      subscriptionEndsAt: end && !Number.isNaN(end.getTime()) ? end : null,
      active: nullable(data.subscription.active),
      requestsToday: data.requests.current,
      dailyLimit: data.requests.limit_day,
    };
  }

  async listCompetitions(
    query: { competitionExtId?: string; season?: number },
    options: ProviderCallOptions = {},
  ): Promise<ProviderList<ProviderCompetition>> {
    const params: Record<string, string | number> = {};
    if (query.competitionExtId !== undefined) {
      assertExtId(query.competitionExtId, 'competitionExtId');
      params.id = query.competitionExtId;
    }
    if (query.season !== undefined) params.season = query.season;
    const result = await this.client.get({
      endpoint: '/leagues',
      params,
      schema: looseArray,
      priority: options.priority ?? 'normal',
      cacheTtlSeconds: TTL.leagues,
    });
    assertSinglePage(result, '/leagues');
    return parseEach(result.data, leagueItemSchema, (item) => ({
      externalId: toExtId(item.league.id),
      name: item.league.name,
      type: competitionType(item.league.type),
      logoUrl: nullable(item.league.logo),
      country: item.country
        ? {
            name: item.country.name,
            code: nullable(item.country.code),
            flagUrl: nullable(item.country.flag),
          }
        : null,
      seasons: item.seasons.map((season) => ({
        year: season.year,
        startsOn: isoDay(season.start),
        endsOn: isoDay(season.end),
        isCurrent: season.current ?? false,
        coverage: nullable(season.coverage),
      })),
    }));
  }

  async listFixtures(
    query: FixtureQuery,
    options: ProviderCallOptions = {},
  ): Promise<ProviderList<ProviderFixture>> {
    let params: RequestParams;
    let cacheTtlSeconds: number;
    if (query.kind === 'season') {
      assertExtId(query.competitionExtId, 'competitionExtId');
      params = { league: query.competitionExtId, season: query.season };
      cacheTtlSeconds = TTL.seasonFixtures;
    } else {
      if (!DATE_RE.test(query.date)) throw new RangeError('date debe tener formato YYYY-MM-DD');
      params = { date: query.date };
      cacheTtlSeconds = TTL.dayFixtures;
    }
    const result = await this.client.get({
      endpoint: '/fixtures',
      params,
      schema: looseArray,
      priority: options.priority ?? 'normal',
      cacheTtlSeconds,
    });
    assertSinglePage(result, '/fixtures');
    return parseEach(result.data, fixtureItemSchema, mapFixture);
  }

  async getFixtureDetails(
    fixtureExtIds: readonly string[],
    options: ProviderCallOptions = {},
  ): Promise<ProviderList<ProviderFixtureDetails>> {
    const ids = [...new Set(fixtureExtIds)];
    if (ids.length === 0) return { items: [], rejected: [] };
    if (ids.length > MAX_FIXTURE_DETAIL_IDS) {
      throw new RangeError(`Máximo ${MAX_FIXTURE_DETAIL_IDS} partidos por llamada de detalle`);
    }
    ids.forEach((value) => assertExtId(value, 'fixtureExtId'));
    const result = await this.client.get({
      endpoint: '/fixtures',
      // Orden estable: la misma petición produce la misma clave de caché y deduplicación.
      params: { ids: [...ids].sort((a, b) => Number(a) - Number(b)).join('-') },
      schema: looseArray,
      priority: options.priority ?? 'normal',
      cacheTtlSeconds: TTL.fixtureDetails,
    });
    assertSinglePage(result, '/fixtures');
    return parseEach(result.data, fixtureDetailItemSchema, mapDetails);
  }

  async getStandings(
    query: { competitionExtId: string; season: number },
    options: ProviderCallOptions = {},
  ): Promise<readonly ProviderStandingTable[]> {
    assertExtId(query.competitionExtId, 'competitionExtId');
    // Una clasificación a medias engañaría: aquí cualquier fila inválida invalida la respuesta.
    const result = await this.client.get({
      endpoint: '/standings',
      params: { league: query.competitionExtId, season: query.season },
      schema: standingsResponseSchema,
      priority: options.priority ?? 'normal',
      cacheTtlSeconds: TTL.standings,
    });
    assertSinglePage(result, '/standings');
    return result.data.flatMap((entry) =>
      entry.league.standings.map((rows) => ({
        group: rows[0]?.group?.trim() ?? '',
        rows: rows.map((row) => ({
          rank: row.rank,
          team: {
            externalId: toExtId(row.team.id),
            name: row.team.name,
            logoUrl: nullable(row.team.logo),
          },
          points: row.points,
          goalsDiff: row.goalsDiff,
          form: nullable(row.form),
          description: nullable(row.description),
          all: {
            played: row.all.played,
            win: row.all.win,
            draw: row.all.draw,
            lose: row.all.lose,
            goalsFor: row.all.goals.for,
            goalsAgainst: row.all.goals.against,
          },
        })),
      })),
    );
  }
}
