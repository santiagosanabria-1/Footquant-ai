import { z } from 'zod';
import { dataKindSchema } from './common.js';

const teamRefSchema = z.object({ id: z.uuid(), name: z.string() });

export const dashboardFixtureSchema = z.object({
  id: z.uuid(),
  /** Instante UTC en ISO 8601; la interfaz lo presenta en America/Bogota. */
  kickoffAt: z.iso.datetime({ offset: true }),
  statusCode: z.string(),
  round: z.string().nullable(),
  competition: z.object({ id: z.uuid(), name: z.string() }),
  home: teamRefSchema,
  away: teamRefSchema,
  score: z.object({ home: z.number().int().min(0), away: z.number().int().min(0) }).nullable(),
  dataKind: dataKindSchema,
});
export type DashboardFixture = z.infer<typeof dashboardFixtureSchema>;

export const dashboardOverviewSchema = z.object({
  generatedAt: z.iso.datetime({ offset: true }),
  /** Ventana usada para próximos y recientes, en días. */
  windowDays: z.number().int().positive(),
  totals: z.object({
    competitions: z.number().int().min(0),
    teams: z.number().int().min(0),
    fixtures: z.number().int().min(0),
  }),
  upcoming: z.array(dashboardFixtureSchema),
  recent: z.array(dashboardFixtureSchema),
  /** true si alguna fila mostrada es sintética: la interfaz debe rotularlo. */
  containsSynthetic: z.boolean(),
});
export type DashboardOverview = z.infer<typeof dashboardOverviewSchema>;
