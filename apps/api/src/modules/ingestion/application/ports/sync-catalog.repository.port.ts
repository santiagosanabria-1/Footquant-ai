import type {
  ProviderCompetition,
  ProviderFixture,
  ProviderFixtureDetails,
  ProviderStandingTable,
} from '../../domain/provider-models.js';

export const SYNC_CATALOG_REPOSITORY = Symbol('SYNC_CATALOG_REPOSITORY');

export interface TrackedCompetitionRef {
  readonly competitionId: string;
  readonly externalId: string;
  readonly name: string;
  /** Temporada marcada como actual por la fuente; null si aún no se conoce. */
  readonly currentSeason: { readonly id: string; readonly year: number } | null;
}

export interface FixtureUpsertResult {
  readonly upserted: number;
  /** Partidos cuya competición/temporada no está en el catálogo local. */
  readonly skipped: number;
}

/** Escritura del catálogo deportivo a partir de modelos normalizados del proveedor. */
export interface SyncCatalogRepository {
  /** Competiciones seguidas por alguna organización, con sincronización activa. */
  listTracked(): Promise<TrackedCompetitionRef[]>;
  upsertCompetition(
    competition: ProviderCompetition,
    fetchedAt: Date,
  ): Promise<{ competitionId: string; records: number }>;
  track(organizationSlug: string, competitionId: string): Promise<void>;
  upsertFixtures(
    fixtures: readonly ProviderFixture[],
    fetchedAt: Date,
  ): Promise<FixtureUpsertResult>;
  /** Ids externos de partidos terminados, sin detalle, en la ventana dada. */
  listFixturesNeedingDetails(query: { from: Date; to: Date; limit: number }): Promise<string[]>;
  saveFixtureDetails(details: ProviderFixtureDetails, fetchedAt: Date): Promise<number>;
  /** Inserta un snapshot solo si el contenido cambió. Devuelve las filas guardadas (0 si no cambió). */
  saveStandings(
    seasonId: string,
    tables: readonly ProviderStandingTable[],
    takenAt: Date,
  ): Promise<number>;
}
