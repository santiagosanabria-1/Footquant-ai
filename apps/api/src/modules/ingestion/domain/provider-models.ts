/**
 * Modelos normalizados que devuelve un `FootballDataProvider`. Son independientes del
 * proveedor: los ids externos son texto y los instantes, `Date` en UTC.
 */
export interface ProviderAccountStatus {
  readonly plan: string | null;
  readonly subscriptionEndsAt: Date | null;
  readonly active: boolean | null;
  readonly requestsToday: number;
  readonly dailyLimit: number;
}

export type ProviderCompetitionType = 'league' | 'cup' | 'other';

/** Cobertura declarada por la fuente en el momento de la llamada (no garantiza datos). */
export type ProviderCoverage = Readonly<Record<string, unknown>>;

export interface ProviderSeason {
  readonly year: number;
  /** `YYYY-MM-DD` o null si la fuente no lo da. */
  readonly startsOn: string | null;
  readonly endsOn: string | null;
  readonly isCurrent: boolean;
  readonly coverage: ProviderCoverage | null;
}

export interface ProviderCountryRef {
  readonly name: string;
  readonly code: string | null;
  readonly flagUrl: string | null;
}

export interface ProviderCompetition {
  readonly externalId: string;
  readonly name: string;
  readonly type: ProviderCompetitionType;
  readonly logoUrl: string | null;
  readonly country: ProviderCountryRef | null;
  readonly seasons: readonly ProviderSeason[];
}

export interface ProviderTeamRef {
  readonly externalId: string;
  readonly name: string;
  readonly logoUrl: string | null;
}

export interface ProviderVenueRef {
  readonly externalId: string;
  readonly name: string;
  readonly city: string | null;
}

export interface ScorePair {
  readonly home: number | null;
  readonly away: number | null;
}

export interface ProviderFixture {
  readonly externalId: string;
  readonly competitionExtId: string;
  readonly season: number;
  readonly round: string | null;
  readonly kickoffAt: Date;
  readonly statusCode: string;
  readonly statusElapsed: number | null;
  readonly referee: string | null;
  readonly venue: ProviderVenueRef | null;
  readonly home: ProviderTeamRef;
  readonly away: ProviderTeamRef;
  readonly goals: ScorePair;
  readonly score: {
    readonly halftime: ScorePair;
    readonly fulltime: ScorePair;
    readonly extratime: ScorePair;
    readonly penalty: ScorePair;
  };
}

export interface ProviderPlayerRef {
  /** Puede faltar en la fuente (p. ej. eventos sin jugador identificado). */
  readonly externalId: string | null;
  readonly name: string | null;
}

export interface ProviderTeamStat {
  readonly teamExtId: string;
  /** Nombre de la métrica tal como lo da la fuente (p. ej. "Ball Possession"). */
  readonly key: string;
  readonly valueNumeric: number | null;
  /** Valor original cuando es texto (p. ej. "32%"). */
  readonly valueText: string | null;
}

export interface ProviderFixtureEvent {
  readonly teamExtId: string | null;
  readonly minute: number;
  readonly extraMinute: number | null;
  readonly type: string;
  readonly detail: string | null;
  readonly comments: string | null;
  readonly player: ProviderPlayerRef;
  readonly assist: ProviderPlayerRef;
}

export interface ProviderLineupPlayer {
  readonly player: ProviderPlayerRef;
  readonly isStarter: boolean;
  readonly shirtNumber: number | null;
  readonly position: string | null;
  readonly grid: string | null;
}

export interface ProviderLineup {
  readonly teamExtId: string;
  readonly formation: string | null;
  readonly coachName: string | null;
  readonly players: readonly ProviderLineupPlayer[];
}

/**
 * Estadísticas de un jugador en un partido. Los subcampos de `statistics` aún no están
 * verificados campo a campo (❓, Fase 4): se conservan tal cual en `raw`.
 */
export interface ProviderFixturePlayerStat {
  readonly teamExtId: string;
  readonly player: ProviderPlayerRef;
  readonly raw: unknown;
}

export interface ProviderFixtureDetails {
  readonly fixture: ProviderFixture;
  readonly teamStats: readonly ProviderTeamStat[];
  readonly events: readonly ProviderFixtureEvent[];
  readonly lineups: readonly ProviderLineup[];
  readonly playerStats: readonly ProviderFixturePlayerStat[];
}

export interface ProviderRecord {
  readonly played: number;
  readonly win: number;
  readonly draw: number;
  readonly lose: number;
  readonly goalsFor: number;
  readonly goalsAgainst: number;
}

export interface ProviderStandingRow {
  readonly rank: number;
  readonly team: ProviderTeamRef;
  readonly points: number;
  readonly goalsDiff: number;
  readonly form: string | null;
  readonly description: string | null;
  readonly all: ProviderRecord;
}

export interface ProviderStandingTable {
  /** Grupo o fase; cadena vacía si la fuente no lo da. */
  readonly group: string;
  readonly rows: readonly ProviderStandingRow[];
}

/** Elemento descartado por no cumplir el contrato; se reporta, nunca se oculta. */
export interface RejectedItem {
  readonly index: number;
  readonly issues: readonly string[];
}

export interface ProviderList<T> {
  readonly items: readonly T[];
  readonly rejected: readonly RejectedItem[];
}
