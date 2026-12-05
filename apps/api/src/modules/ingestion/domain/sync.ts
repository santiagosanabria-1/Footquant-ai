/** Tipos de sincronización programada (docs/API_INTEGRATION.md §4-5). */
export const SYNC_KINDS = [
  'quota-reconcile',
  'competitions',
  'season-fixtures',
  'day-fixtures',
  'fixture-details',
  'standings',
] as const;

export type SyncKind = (typeof SYNC_KINDS)[number];

export function isSyncKind(value: string): value is SyncKind {
  return (SYNC_KINDS as readonly string[]).includes(value);
}

/** Estados de partido terminado (verificados): FT, AET, PEN. */
export const FINISHED_STATUS_CODES = ['FT', 'AET', 'PEN'] as const;

export type SyncRunOutcome = 'succeeded' | 'partial' | 'failed' | 'skipped_quota';

export interface SyncRunResult {
  readonly status: SyncRunOutcome;
  readonly requestsUsed: number;
  readonly recordsUpserted: number;
  /** Resumen legible; nunca incluye secretos ni respuestas crudas. */
  readonly error: string | null;
}
