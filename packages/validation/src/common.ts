import { z } from 'zod';

/** Tipo de dato de toda cifra (ADR-0008). Debe coincidir con DATA_KINDS de @footquant/types. */
export const dataKindSchema = z.enum(['observed', 'estimate', 'simulation', 'synthetic']);

/** Fecha calendario `YYYY-MM-DD` válida (rechaza 2026-02-30). */
export const calendarDateSchema = z.iso.date();

/** Zona horaria IANA reconocida por el runtime. */
export const timeZoneSchema = z.string().refine(
  (tz) => {
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: tz });
      return true;
    } catch {
      return false;
    }
  },
  { message: 'Zona horaria IANA no válida' },
);

export const DEFAULT_TIME_ZONE = 'America/Bogota';

/** Paginación por cursor con límite acotado. */
export const paginationQuerySchema = z.object({
  cursor: z.string().min(1).max(200).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

export type PaginationQuery = z.infer<typeof paginationQuerySchema>;
