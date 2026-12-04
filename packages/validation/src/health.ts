import { z } from 'zod';

export const componentHealthSchema = z.object({
  status: z.enum(['up', 'down']),
  latencyMs: z.number().int().nonnegative(),
  message: z.string().optional(),
});

/** Contrato de GET /health/ready (apps/api). */
export const readinessReportSchema = z.object({
  status: z.enum(['ok', 'degraded']),
  checkedAt: z.iso.datetime(),
  components: z.record(z.string(), componentHealthSchema),
});

export type ReadinessReportDto = z.infer<typeof readinessReportSchema>;
