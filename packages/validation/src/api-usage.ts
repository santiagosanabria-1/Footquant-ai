import { z } from 'zod';
import { calendarDateSchema } from './common.js';

const count = z.number().int().min(0);

export const syncKindSchema = z.enum([
  'quota-reconcile',
  'competitions',
  'season-fixtures',
  'day-fixtures',
  'fixture-details',
  'standings',
]);

export const syncRunStatusSchema = z.enum(['running', 'succeeded', 'partial', 'failed', 'skipped_quota']);

export const endpointUsageSchema = z.object({
  endpoint: z.string(),
  /** Intentos que salieron hacia el proveedor o se rechazaron localmente (no caché). */
  attempts: count,
  cacheHits: count,
  errors: count,
  quotaCost: count,
});

export const syncRunSummarySchema = z.object({
  id: z.uuid(),
  kind: z.string(),
  status: syncRunStatusSchema,
  startedAt: z.iso.datetime({ offset: true }),
  finishedAt: z.iso.datetime({ offset: true }).nullable(),
  requestsUsed: count,
  recordsUpserted: count,
  error: z.string().nullable(),
});

/** Consumo del proveedor deportivo para el panel de administración. */
export const apiUsageSchema = z.object({
  generatedAt: z.iso.datetime({ offset: true }),
  provider: z.string(),
  apiKeyConfigured: z.boolean(),
  syncEnabled: z.boolean(),
  /** Estado del circuit breaker en el proceso de la API (se reinicia con el proceso). */
  circuit: z.enum(['closed', 'open', 'half-open']),
  quota: z.object({
    /** Día de cuota en UTC. */
    day: calendarDateSchema,
    used: count,
    limit: count,
    reserved: count,
    remainingNormal: count,
    remainingHigh: count,
  }),
  /** Últimos días con consumo registrado, del más reciente al más antiguo. */
  history: z.array(z.object({ day: calendarDateSchema, used: count, limit: count })),
  last24h: z.object({
    attempts: count,
    cacheHits: count,
    errors: count,
    quotaCost: count,
    byEndpoint: z.array(endpointUsageSchema),
  }),
  recentRuns: z.array(syncRunSummarySchema),
});

export type ApiUsage = z.infer<typeof apiUsageSchema>;
export type EndpointUsage = z.infer<typeof endpointUsageSchema>;
export type SyncRunSummary = z.infer<typeof syncRunSummarySchema>;
