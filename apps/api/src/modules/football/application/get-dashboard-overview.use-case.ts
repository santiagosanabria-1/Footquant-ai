import { Inject, Injectable } from '@nestjs/common';
import type { DashboardFixture, DashboardOverview } from '@footquant/validation';
import { CLOCK, type Clock } from '../../../common/time/clock.js';
import { dataKindOf, type FixtureSummary, scoreOf } from '../domain/fixture-summary.js';
import { FIXTURE_READ_REPOSITORY, type FixtureReadRepository } from './ports/fixture-read.repository.port.js';

export const DASHBOARD_WINDOW_DAYS = 7;
export const DASHBOARD_LIST_LIMIT = 10;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Resumen del panel: próximos partidos y resultados recientes de la BD (nunca del proveedor). */
@Injectable()
export class GetDashboardOverviewUseCase {
  constructor(
    @Inject(FIXTURE_READ_REPOSITORY) private readonly fixtures: FixtureReadRepository,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(): Promise<DashboardOverview> {
    const now = this.clock.now();
    const window = DASHBOARD_WINDOW_DAYS * DAY_MS;
    const [upcoming, recent, totals] = await Promise.all([
      this.fixtures.listByKickoffWindow({
        from: now,
        to: new Date(now.getTime() + window),
        order: 'asc',
        withScoreOnly: false,
        limit: DASHBOARD_LIST_LIMIT,
      }),
      this.fixtures.listByKickoffWindow({
        from: new Date(now.getTime() - window),
        to: now,
        order: 'desc',
        withScoreOnly: true,
        limit: DASHBOARD_LIST_LIMIT,
      }),
      this.fixtures.countCatalog(),
    ]);

    return {
      generatedAt: now.toISOString(),
      windowDays: DASHBOARD_WINDOW_DAYS,
      totals,
      upcoming: upcoming.map(toDto),
      recent: recent.map(toDto),
      containsSynthetic: [...upcoming, ...recent].some((f) => f.isSynthetic),
    };
  }
}

function toDto(fixture: FixtureSummary): DashboardFixture {
  return {
    id: fixture.id,
    kickoffAt: fixture.kickoffAt.toISOString(),
    statusCode: fixture.statusCode,
    round: fixture.round,
    competition: fixture.competition,
    home: fixture.home,
    away: fixture.away,
    score: scoreOf(fixture),
    dataKind: dataKindOf(fixture.isSynthetic),
  };
}
