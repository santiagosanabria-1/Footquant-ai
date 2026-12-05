import type { SyncRunSummary } from '@footquant/validation';

export const SYNC_KIND_LABELS: Record<string, string> = {
  'quota-reconcile': 'Reconciliación de cuota',
  competitions: 'Competiciones y temporadas',
  'season-fixtures': 'Calendario de temporada',
  'day-fixtures': 'Partidos del día',
  'fixture-details': 'Detalle post-partido',
  standings: 'Clasificaciones',
};

export const SYNC_STATUS_LABELS: Record<SyncRunSummary['status'], string> = {
  running: 'En curso',
  succeeded: 'Completada',
  partial: 'Parcial',
  failed: 'Fallida',
  skipped_quota: 'Omitida por cuota',
};

export const CIRCUIT_LABELS = {
  closed: 'Disponible',
  open: 'Pausado tras fallos',
  'half-open': 'En prueba',
} as const;
