import type { FixtureSummary } from '../../domain/fixture-summary.js';

export const FIXTURE_READ_REPOSITORY = Symbol('FIXTURE_READ_REPOSITORY');

export interface FixtureWindowQuery {
  readonly from: Date;
  readonly to: Date;
  readonly order: 'asc' | 'desc';
  /** true: solo partidos con marcador almacenado. */
  readonly withScoreOnly: boolean;
  readonly limit: number;
}

export interface FixtureReadRepository {
  listByKickoffWindow(query: FixtureWindowQuery): Promise<FixtureSummary[]>;
  countCatalog(): Promise<{ competitions: number; teams: number; fixtures: number }>;
}
