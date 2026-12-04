import type { DataKind } from '@footquant/types';

/** Partido tal como lo necesita el panel; solo datos almacenados, nada inferido. */
export interface FixtureSummary {
  readonly id: string;
  readonly kickoffAt: Date;
  readonly statusCode: string;
  readonly round: string | null;
  readonly competition: { readonly id: string; readonly name: string };
  readonly home: { readonly id: string; readonly name: string };
  readonly away: { readonly id: string; readonly name: string };
  readonly homeGoals: number | null;
  readonly awayGoals: number | null;
  readonly isSynthetic: boolean;
}

/** Procedencia de una fila (ADR-0008): los datos de catálogo son observados o sintéticos. */
export function dataKindOf(isSynthetic: boolean): Extract<DataKind, 'observed' | 'synthetic'> {
  return isSynthetic ? 'synthetic' : 'observed';
}

/** Marcador solo si la fuente trae ambos goles; nunca se completa uno ausente. */
export function scoreOf(fixture: Pick<FixtureSummary, 'homeGoals' | 'awayGoals'>): { home: number; away: number } | null {
  return fixture.homeGoals !== null && fixture.awayGoals !== null
    ? { home: fixture.homeGoals, away: fixture.awayGoals }
    : null;
}
