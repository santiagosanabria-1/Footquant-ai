import { createHash } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma/client.js';
import { PrismaService } from '../../../../infrastructure/prisma/prisma.service.js';
import type {
  FixtureUpsertResult,
  SyncCatalogRepository,
  TrackedCompetitionRef,
} from '../../application/ports/sync-catalog.repository.port.js';
import type {
  ProviderCompetition,
  ProviderFixture,
  ProviderFixtureDetails,
  ProviderFixtureEvent,
  ProviderPlayerRef,
  ProviderStandingTable,
  ProviderTeamRef,
} from '../../domain/provider-models.js';
import { FINISHED_STATUS_CODES } from '../../domain/sync.js';

export const SYNC_CATALOG_PROVIDER = Symbol('SYNC_CATALOG_PROVIDER');

type Tx = Prisma.TransactionClient;

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

/** `YYYY-MM-DD` → medianoche UTC (columnas `@db.Date`). */
function dateOnly(value: string | null): Date | null {
  return value ? new Date(`${value}T00:00:00.000Z`) : null;
}

function clip(value: string | null | undefined, max: number): string | null {
  if (value === null || value === undefined) return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : null;
}

/** La fuente no da id de evento: hash determinista de sus campos (docs/DATABASE.md). */
export function eventHash(fixtureExtId: string, event: ProviderFixtureEvent): string {
  return sha256(
    JSON.stringify([
      fixtureExtId,
      event.minute,
      event.extraMinute,
      event.type,
      event.detail,
      event.teamExtId,
      event.player.externalId,
      event.player.name,
    ]),
  );
}

/**
 * Escritura del catálogo con upserts por `(provider, external_id)`. Todo lo que escribe es
 * dato observado de la fuente (`is_synthetic = false`).
 */
@Injectable()
export class PrismaSyncCatalogRepository implements SyncCatalogRepository {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(SYNC_CATALOG_PROVIDER) private readonly provider: string,
  ) {}

  async listTracked(): Promise<TrackedCompetitionRef[]> {
    const rows = await this.prisma.competition.findMany({
      where: { provider: this.provider, trackers: { some: { syncEnabled: true } } },
      select: {
        id: true,
        externalId: true,
        name: true,
        seasons: {
          where: { isCurrent: true },
          orderBy: { year: 'desc' },
          take: 1,
          select: { id: true, year: true },
        },
      },
      orderBy: { name: 'asc' },
    });
    return rows.map((row) => ({
      competitionId: row.id,
      externalId: row.externalId,
      name: row.name,
      currentSeason: row.seasons[0] ?? null,
    }));
  }

  async upsertCompetition(
    competition: ProviderCompetition,
    fetchedAt: Date,
  ): Promise<{ competitionId: string; records: number }> {
    return this.prisma.$transaction(async (tx) => {
      let countryId: string | null = null;
      if (competition.country) {
        // La fuente identifica los países por nombre (docs/DATABASE.md).
        const country = await tx.country.upsert({
          where: {
            provider_externalId: {
              provider: this.provider,
              externalId: competition.country.name.slice(0, 64),
            },
          },
          create: {
            provider: this.provider,
            externalId: competition.country.name.slice(0, 64),
            name: competition.country.name.slice(0, 120),
            code: clip(competition.country.code, 8),
            flagUrl: clip(competition.country.flagUrl, 512),
            fetchedAt,
          },
          update: {
            code: clip(competition.country.code, 8),
            flagUrl: clip(competition.country.flagUrl, 512),
            fetchedAt,
          },
          select: { id: true },
        });
        countryId = country.id;
      }
      const data = {
        name: competition.name.slice(0, 160),
        type: competition.type,
        logoUrl: clip(competition.logoUrl, 512),
        countryId,
        fetchedAt,
      };
      const row = await tx.competition.upsert({
        where: {
          provider_externalId: { provider: this.provider, externalId: competition.externalId },
        },
        create: { provider: this.provider, externalId: competition.externalId, ...data },
        update: data,
        select: { id: true },
      });
      for (const season of competition.seasons) {
        const seasonData = {
          startsOn: dateOnly(season.startsOn),
          endsOn: dateOnly(season.endsOn),
          isCurrent: season.isCurrent,
          providerCoverage:
            season.coverage === null ? Prisma.DbNull : (season.coverage as Prisma.InputJsonObject),
          fetchedAt,
        };
        await tx.season.upsert({
          where: { competitionId_year: { competitionId: row.id, year: season.year } },
          create: { competitionId: row.id, year: season.year, ...seasonData },
          update: seasonData,
        });
      }
      return { competitionId: row.id, records: 1 + competition.seasons.length };
    });
  }

  async track(organizationSlug: string, competitionId: string): Promise<void> {
    const organization = await this.prisma.organization.findUnique({
      where: { slug: organizationSlug },
      select: { id: true },
    });
    if (!organization) throw new Error(`No existe la organización "${organizationSlug}"`);
    await this.prisma.trackedCompetition.upsert({
      where: { organizationId_competitionId: { organizationId: organization.id, competitionId } },
      create: { organizationId: organization.id, competitionId },
      update: { syncEnabled: true },
    });
  }

  async upsertFixtures(
    fixtures: readonly ProviderFixture[],
    fetchedAt: Date,
  ): Promise<FixtureUpsertResult> {
    let upserted = 0;
    let skipped = 0;
    const seasonCache = new Map<string, string | null>();
    for (const fixture of fixtures) {
      const key = `${fixture.competitionExtId}:${fixture.season}`;
      if (!seasonCache.has(key)) {
        const season = await this.prisma.season.findFirst({
          where: {
            year: fixture.season,
            competition: { provider: this.provider, externalId: fixture.competitionExtId },
          },
          select: { id: true },
        });
        seasonCache.set(key, season?.id ?? null);
      }
      const seasonId = seasonCache.get(key);
      if (!seasonId) {
        skipped += 1;
        continue;
      }
      await this.prisma.$transaction((tx) => this.upsertFixture(tx, seasonId, fixture, fetchedAt));
      upserted += 1;
    }
    return { upserted, skipped };
  }

  async listFixturesNeedingDetails(query: {
    from: Date;
    to: Date;
    limit: number;
  }): Promise<string[]> {
    const rows = await this.prisma.fixture.findMany({
      where: {
        provider: this.provider,
        isSynthetic: false,
        statusCode: { in: [...FINISHED_STATUS_CODES] },
        kickoffAt: { gte: query.from, lte: query.to },
        season: { competition: { trackers: { some: { syncEnabled: true } } } },
        events: { none: {} },
        lineups: { none: {} },
        teamStats: { none: {} },
      },
      orderBy: { kickoffAt: 'desc' },
      take: query.limit,
      select: { externalId: true },
    });
    return rows.map((row) => row.externalId);
  }

  async saveFixtureDetails(details: ProviderFixtureDetails, fetchedAt: Date): Promise<number> {
    const fixtureExtId = details.fixture.externalId;
    const existing = await this.prisma.fixture.findUnique({
      where: { provider_externalId: { provider: this.provider, externalId: fixtureExtId } },
      select: { seasonId: true },
    });
    if (!existing) return 0;

    return this.prisma.$transaction(
      async (tx) => {
        const fixtureId = await this.upsertFixture(
          tx,
          existing.seasonId,
          details.fixture,
          fetchedAt,
        );
        const teamIds = new Map<string, string>([
          [details.fixture.home.externalId, await this.teamId(tx, details.fixture.home, fetchedAt)],
          [details.fixture.away.externalId, await this.teamId(tx, details.fixture.away, fetchedAt)],
        ]);
        const team = (extId: string | null) => (extId ? (teamIds.get(extId) ?? null) : null);
        let records = 0;

        // Reemplazo completo: el detalle de un partido terminado es inmutable salvo corrección.
        await tx.fixtureTeamStat.deleteMany({ where: { fixtureId } });
        await tx.fixtureEvent.deleteMany({ where: { fixtureId } });
        await tx.lineup.deleteMany({ where: { fixtureId } });
        await tx.fixturePlayerStat.deleteMany({ where: { fixtureId } });

        const stats = details.teamStats.flatMap((stat) => {
          const teamId = team(stat.teamExtId);
          return teamId
            ? [
                {
                  fixtureId,
                  teamId,
                  statKey: stat.key,
                  valueNumeric: stat.valueNumeric,
                  valueText: stat.valueText,
                  fetchedAt,
                },
              ]
            : [];
        });
        records += (await tx.fixtureTeamStat.createMany({ data: stats, skipDuplicates: true }))
          .count;

        const events = [];
        for (const event of details.events) {
          events.push({
            fixtureId,
            teamId: team(event.teamExtId),
            playerId: await this.playerId(tx, event.player, fetchedAt),
            assistPlayerId: await this.playerId(tx, event.assist, fetchedAt),
            minute: event.minute,
            extraMinute: event.extraMinute,
            type: event.type.slice(0, 32),
            detail: clip(event.detail, 96),
            comments: clip(event.comments, 255),
            eventHash: eventHash(fixtureExtId, event),
            fetchedAt,
          });
        }
        records += (await tx.fixtureEvent.createMany({ data: events, skipDuplicates: true })).count;

        for (const lineup of details.lineups) {
          const teamId = team(lineup.teamExtId);
          if (!teamId) continue;
          const created = await tx.lineup.create({
            data: {
              fixtureId,
              teamId,
              formation: clip(lineup.formation, 16),
              coachName: clip(lineup.coachName, 160),
              fetchedAt,
            },
            select: { id: true },
          });
          const players = [];
          for (const entry of lineup.players) {
            const playerId = await this.playerId(tx, entry.player, fetchedAt);
            if (!playerId) continue;
            players.push({
              lineupId: created.id,
              playerId,
              isStarter: entry.isStarter,
              position: clip(entry.position, 16),
              grid: clip(entry.grid, 8),
              shirtNumber: entry.shirtNumber,
            });
          }
          records +=
            1 + (await tx.lineupPlayer.createMany({ data: players, skipDuplicates: true })).count;
        }

        const playerStats = [];
        for (const entry of details.playerStats) {
          const teamId = team(entry.teamExtId);
          const playerId = await this.playerId(tx, entry.player, fetchedAt);
          if (!teamId || !playerId) continue;
          // Subcampos aún no verificados (❓): se guardan tal cual en `extra`; columnas tipadas vacías.
          playerStats.push({
            fixtureId,
            playerId,
            teamId,
            extra: JSON.parse(JSON.stringify(entry.raw ?? null)) as Prisma.InputJsonValue,
            fetchedAt,
          });
        }
        records += (
          await tx.fixturePlayerStat.createMany({ data: playerStats, skipDuplicates: true })
        ).count;
        return records;
      },
      { timeout: 30_000 },
    );
  }

  async saveStandings(
    seasonId: string,
    tables: readonly ProviderStandingTable[],
    takenAt: Date,
  ): Promise<number> {
    const contentHash = sha256(JSON.stringify(tables));
    const exists = await this.prisma.standingSnapshot.findUnique({
      where: { seasonId_contentHash: { seasonId, contentHash } },
      select: { id: true },
    });
    if (exists) return 0;
    return this.prisma.$transaction(async (tx) => {
      const snapshot = await tx.standingSnapshot.create({
        data: { seasonId, takenAt, contentHash },
        select: { id: true },
      });
      const rows = [];
      for (const table of tables) {
        for (const row of table.rows) {
          rows.push({
            snapshotId: snapshot.id,
            teamId: await this.teamId(tx, row.team, takenAt),
            groupName: table.group.slice(0, 96),
            rank: row.rank,
            points: row.points,
            played: row.all.played,
            win: row.all.win,
            draw: row.all.draw,
            loss: row.all.lose,
            goalsFor: row.all.goalsFor,
            goalsAgainst: row.all.goalsAgainst,
            form: clip(row.form, 16),
          });
        }
      }
      return (await tx.standingRow.createMany({ data: rows, skipDuplicates: true })).count;
    });
  }

  private async upsertFixture(
    tx: Tx,
    seasonId: string,
    fixture: ProviderFixture,
    fetchedAt: Date,
  ): Promise<string> {
    const homeTeamId = await this.teamId(tx, fixture.home, fetchedAt);
    const awayTeamId = await this.teamId(tx, fixture.away, fetchedAt);
    const venueId = fixture.venue
      ? (
          await tx.venue.upsert({
            where: {
              provider_externalId: {
                provider: this.provider,
                externalId: fixture.venue.externalId,
              },
            },
            create: {
              provider: this.provider,
              externalId: fixture.venue.externalId,
              name: fixture.venue.name.slice(0, 160),
              city: clip(fixture.venue.city, 120),
              fetchedAt,
            },
            update: {
              name: fixture.venue.name.slice(0, 160),
              city: clip(fixture.venue.city, 120),
              fetchedAt,
            },
            select: { id: true },
          })
        ).id
      : null;
    const refereeName = clip(fixture.referee, 160);
    const refereeId = refereeName
      ? (
          await tx.referee.upsert({
            where: { name: refereeName },
            create: { name: refereeName },
            update: {},
            select: { id: true },
          })
        ).id
      : null;
    const data = {
      seasonId,
      round: clip(fixture.round, 96),
      kickoffAt: fixture.kickoffAt,
      statusCode: fixture.statusCode.slice(0, 16),
      statusElapsed: fixture.statusElapsed,
      homeTeamId,
      awayTeamId,
      venueId,
      refereeId,
      homeGoals: fixture.goals.home,
      awayGoals: fixture.goals.away,
      htHomeGoals: fixture.score.halftime.home,
      htAwayGoals: fixture.score.halftime.away,
      etHomeGoals: fixture.score.extratime.home,
      etAwayGoals: fixture.score.extratime.away,
      penHomeGoals: fixture.score.penalty.home,
      penAwayGoals: fixture.score.penalty.away,
      fetchedAt,
    };
    const row = await tx.fixture.upsert({
      where: { provider_externalId: { provider: this.provider, externalId: fixture.externalId } },
      create: { provider: this.provider, externalId: fixture.externalId, ...data },
      update: data,
      select: { id: true },
    });
    return row.id;
  }

  private async teamId(tx: Tx, team: ProviderTeamRef, fetchedAt: Date): Promise<string> {
    const data = { name: team.name.slice(0, 160), logoUrl: clip(team.logoUrl, 512), fetchedAt };
    const row = await tx.team.upsert({
      where: { provider_externalId: { provider: this.provider, externalId: team.externalId } },
      create: { provider: this.provider, externalId: team.externalId, ...data },
      update: data,
      select: { id: true },
    });
    return row.id;
  }

  /**
   * Jugador por id de la fuente. Sin id, o sin nombre y sin registro previo, no se crea:
   * no se inventan identidades ni nombres de relleno.
   */
  private async playerId(
    tx: Tx,
    player: ProviderPlayerRef,
    fetchedAt: Date,
  ): Promise<string | null> {
    if (!player.externalId) return null;
    const where = {
      provider_externalId: { provider: this.provider, externalId: player.externalId },
    };
    const name = clip(player.name, 160);
    if (!name) {
      return (await tx.player.findUnique({ where, select: { id: true } }))?.id ?? null;
    }
    const row = await tx.player.upsert({
      where,
      create: { provider: this.provider, externalId: player.externalId, name, fetchedAt },
      update: { name, fetchedAt },
      select: { id: true },
    });
    return row.id;
  }
}
