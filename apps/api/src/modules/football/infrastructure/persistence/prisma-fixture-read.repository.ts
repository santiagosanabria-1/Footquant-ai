import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../infrastructure/prisma/prisma.service.js';
import type {
  FixtureReadRepository,
  FixtureWindowQuery,
} from '../../application/ports/fixture-read.repository.port.js';
import type { FixtureSummary } from '../../domain/fixture-summary.js';

@Injectable()
export class PrismaFixtureReadRepository implements FixtureReadRepository {
  constructor(private readonly prisma: PrismaService) {}

  async listByKickoffWindow(query: FixtureWindowQuery): Promise<FixtureSummary[]> {
    const rows = await this.prisma.fixture.findMany({
      where: {
        kickoffAt: { gte: query.from, lte: query.to },
        ...(query.withScoreOnly ? { homeGoals: { not: null }, awayGoals: { not: null } } : {}),
      },
      orderBy: { kickoffAt: query.order },
      take: query.limit,
      select: {
        id: true,
        kickoffAt: true,
        statusCode: true,
        round: true,
        homeGoals: true,
        awayGoals: true,
        isSynthetic: true,
        season: { select: { competition: { select: { id: true, name: true } } } },
        homeTeam: { select: { id: true, name: true } },
        awayTeam: { select: { id: true, name: true } },
      },
    });
    return rows.map((row) => ({
      id: row.id,
      kickoffAt: row.kickoffAt,
      statusCode: row.statusCode,
      round: row.round,
      competition: row.season.competition,
      home: row.homeTeam,
      away: row.awayTeam,
      homeGoals: row.homeGoals,
      awayGoals: row.awayGoals,
      isSynthetic: row.isSynthetic,
    }));
  }

  async countCatalog(): Promise<{ competitions: number; teams: number; fixtures: number }> {
    const [competitions, teams, fixtures] = await Promise.all([
      this.prisma.competition.count(),
      this.prisma.team.count(),
      this.prisma.fixture.count(),
    ]);
    return { competitions, teams, fixtures };
  }
}
