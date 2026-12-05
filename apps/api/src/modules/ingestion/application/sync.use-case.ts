import { Inject, Injectable, Logger } from '@nestjs/common';
import { CLOCK, type Clock } from '../../../common/time/clock.js';
import { QuotaExhaustedError } from '../domain/errors.js';
import type { ProviderList } from '../domain/provider-models.js';
import type { SyncKind, SyncRunResult } from '../domain/sync.js';
import {
  FOOTBALL_DATA_PROVIDER,
  MAX_FIXTURE_DETAIL_IDS,
  type FootballDataProvider,
} from './ports/football-data-provider.port.js';
import { QUOTA_LEDGER, type QuotaLedger } from './ports/quota-ledger.port.js';
import {
  SYNC_CATALOG_REPOSITORY,
  type SyncCatalogRepository,
} from './ports/sync-catalog.repository.port.js';
import { SYNC_RUN_RECORDER, type SyncRunRecorder } from './ports/sync-run.recorder.port.js';

/** Ventana en la que se busca el detalle de partidos terminados (incluye el reintento a 24 h). */
export const DETAIL_LOOKBACK_DAYS = 3;
/** Lotes de detalle por ejecución: acota el gasto de cuota de cada job (≈1 solicitud por lote). */
export const DETAIL_BATCHES_PER_RUN = 2;

const DAY_MS = 24 * 3600 * 1000;

/** Avance de una ejecución: se acumula y se convierte en `SyncRunResult`. */
class RunProgress {
  records = 0;
  readonly problems: string[] = [];

  addRejected(scope: string, list: ProviderList<unknown>): void {
    if (list.rejected.length > 0) {
      this.problems.push(`${scope}: ${list.rejected.length} elementos fuera de contrato`);
    }
  }
}

/**
 * Sincronización incremental: cada tipo hace el mínimo de solicitudes y escribe con upserts
 * idempotentes. Las peticiones de usuario nunca llegan aquí directamente (solo jobs).
 */
@Injectable()
export class SyncUseCase {
  private readonly logger = new Logger(SyncUseCase.name);

  constructor(
    @Inject(FOOTBALL_DATA_PROVIDER) private readonly provider: FootballDataProvider,
    @Inject(SYNC_CATALOG_REPOSITORY) private readonly catalog: SyncCatalogRepository,
    @Inject(SYNC_RUN_RECORDER) private readonly runs: SyncRunRecorder,
    @Inject(QUOTA_LEDGER) private readonly ledger: QuotaLedger,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** Ejecuta un tipo de sincronización y deja constancia en `sync_run`. Nunca lanza por cuota. */
  async run(kind: SyncKind): Promise<SyncRunResult> {
    const runId = await this.runs.start(kind);
    // Con un worker de concurrencia 1, la diferencia del contador es el gasto de esta ejecución.
    const before = (await this.ledger.snapshot()).used;
    const progress = new RunProgress();
    let result: SyncRunResult;
    try {
      await this.execute(kind, progress);
      result = await this.result(
        progress.problems.length > 0 ? 'partial' : 'succeeded',
        before,
        progress,
      );
    } catch (error) {
      const quota = error instanceof QuotaExhaustedError;
      const message =
        error instanceof Error ? `${error.name}: ${error.message}` : 'Error desconocido';
      progress.problems.push(message);
      if (!quota) this.logger.error({ err: error, kind }, 'Sincronización fallida');
      result = await this.result(quota ? 'skipped_quota' : 'failed', before, progress);
    }
    await this.runs.finish(runId, result);
    return result;
  }

  /** Alta de una competición a seguir (CLI): la trae del proveedor y la guarda. */
  async trackCompetition(
    competitionExtId: string,
    organizationSlug: string,
  ): Promise<{ competitionId: string; name: string }> {
    const list = await this.provider.listCompetitions({ competitionExtId }, { priority: 'high' });
    const competition = list.items.find((item) => item.externalId === competitionExtId);
    if (!competition) {
      throw new Error(`La fuente no devolvió la competición ${competitionExtId}`);
    }
    const { competitionId } = await this.catalog.upsertCompetition(competition, this.clock.now());
    await this.catalog.track(organizationSlug, competitionId);
    return { competitionId, name: competition.name };
  }

  private async execute(kind: SyncKind, progress: RunProgress): Promise<void> {
    switch (kind) {
      case 'quota-reconcile':
        return this.reconcileQuota();
      case 'competitions':
        return this.syncCompetitions(progress);
      case 'season-fixtures':
        return this.syncSeasonFixtures(progress);
      case 'day-fixtures':
        return this.syncDayFixtures(progress);
      case 'fixture-details':
        return this.syncFixtureDetails(progress);
      case 'standings':
        return this.syncStandings(progress);
    }
  }

  private async reconcileQuota(): Promise<void> {
    const status = await this.provider.getAccountStatus();
    await this.ledger.reconcile({ used: status.requestsToday, limit: status.dailyLimit });
  }

  private async syncCompetitions(progress: RunProgress): Promise<void> {
    for (const tracked of await this.catalog.listTracked()) {
      const list = await this.provider.listCompetitions({ competitionExtId: tracked.externalId });
      progress.addRejected(`/leagues ${tracked.externalId}`, list);
      for (const competition of list.items) {
        progress.records += (
          await this.catalog.upsertCompetition(competition, this.clock.now())
        ).records;
      }
    }
  }

  private async syncSeasonFixtures(progress: RunProgress): Promise<void> {
    for (const tracked of await this.catalog.listTracked()) {
      if (!tracked.currentSeason) {
        progress.problems.push(`${tracked.name}: sin temporada actual (ejecuta "competitions")`);
        continue;
      }
      const list = await this.provider.listFixtures({
        kind: 'season',
        competitionExtId: tracked.externalId,
        season: tracked.currentSeason.year,
      });
      progress.addRejected(`/fixtures ${tracked.externalId}`, list);
      const saved = await this.catalog.upsertFixtures(list.items, this.clock.now());
      progress.records += saved.upserted;
    }
  }

  private async syncDayFixtures(progress: RunProgress): Promise<void> {
    const tracked = await this.catalog.listTracked();
    if (tracked.length === 0) return;
    const wanted = new Set(tracked.map((t) => t.externalId));
    // Día UTC: la fuente filtra por fecha y no se usa el parámetro `timezone`.
    const date = this.clock.now().toISOString().slice(0, 10);
    const list = await this.provider.listFixtures({ kind: 'date', date });
    progress.addRejected(`/fixtures ${date}`, list);
    const saved = await this.catalog.upsertFixtures(
      list.items.filter((fixture) => wanted.has(fixture.competitionExtId)),
      this.clock.now(),
    );
    progress.records += saved.upserted;
  }

  private async syncFixtureDetails(progress: RunProgress): Promise<void> {
    const now = this.clock.now();
    const ids = await this.catalog.listFixturesNeedingDetails({
      from: new Date(now.getTime() - DETAIL_LOOKBACK_DAYS * DAY_MS),
      to: now,
      limit: MAX_FIXTURE_DETAIL_IDS * DETAIL_BATCHES_PER_RUN,
    });
    for (let i = 0; i < ids.length; i += MAX_FIXTURE_DETAIL_IDS) {
      const batch = ids.slice(i, i + MAX_FIXTURE_DETAIL_IDS);
      const list = await this.provider.getFixtureDetails(batch);
      progress.addRejected('/fixtures?ids', list);
      for (const details of list.items) {
        progress.records += await this.catalog.saveFixtureDetails(details, this.clock.now());
      }
    }
  }

  private async syncStandings(progress: RunProgress): Promise<void> {
    for (const tracked of await this.catalog.listTracked()) {
      if (!tracked.currentSeason) continue;
      const tables = await this.provider.getStandings({
        competitionExtId: tracked.externalId,
        season: tracked.currentSeason.year,
      });
      progress.records += await this.catalog.saveStandings(
        tracked.currentSeason.id,
        tables,
        this.clock.now(),
      );
    }
  }

  private async result(
    status: SyncRunResult['status'],
    before: number,
    progress: RunProgress,
  ): Promise<SyncRunResult> {
    let requestsUsed = 0;
    try {
      requestsUsed = Math.max(0, (await this.ledger.snapshot()).used - before);
    } catch (error) {
      this.logger.warn({ err: error }, 'No se pudo leer la cuota al cerrar la ejecución');
    }
    return {
      status,
      requestsUsed,
      recordsUpserted: progress.records,
      error: progress.problems.length > 0 ? progress.problems.join(' · ').slice(0, 2000) : null,
    };
  }
}
