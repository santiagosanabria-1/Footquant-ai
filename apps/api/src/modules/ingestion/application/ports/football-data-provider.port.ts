import type { QuotaPriority } from '../../domain/quota.js';
import type {
  ProviderAccountStatus,
  ProviderCompetition,
  ProviderFixture,
  ProviderFixtureDetails,
  ProviderList,
  ProviderStandingTable,
} from '../../domain/provider-models.js';

export const FOOTBALL_DATA_PROVIDER = Symbol('FOOTBALL_DATA_PROVIDER');

export interface ProviderCallOptions {
  readonly priority?: QuotaPriority;
}

export type FixtureQuery =
  | { readonly kind: 'season'; readonly competitionExtId: string; readonly season: number }
  /** Día `YYYY-MM-DD`, todas las competiciones. */
  | { readonly kind: 'date'; readonly date: string };

/** Máximo de partidos por llamada de detalle (`/fixtures?ids=`, verificado). */
export const MAX_FIXTURE_DETAIL_IDS = 20;

/**
 * Proveedor de datos deportivos (docs/API_INTEGRATION.md §1). Subconjunto que usa la
 * sincronización de la Fase 3; equipos, plantillas, jugadores y lesiones llegan después.
 */
export interface FootballDataProvider {
  readonly id: string;
  getAccountStatus(): Promise<ProviderAccountStatus>;
  listCompetitions(
    query: { readonly competitionExtId?: string; readonly season?: number },
    options?: ProviderCallOptions,
  ): Promise<ProviderList<ProviderCompetition>>;
  listFixtures(
    query: FixtureQuery,
    options?: ProviderCallOptions,
  ): Promise<ProviderList<ProviderFixture>>;
  getFixtureDetails(
    fixtureExtIds: readonly string[],
    options?: ProviderCallOptions,
  ): Promise<ProviderList<ProviderFixtureDetails>>;
  getStandings(
    query: { readonly competitionExtId: string; readonly season: number },
    options?: ProviderCallOptions,
  ): Promise<readonly ProviderStandingTable[]>;
}
