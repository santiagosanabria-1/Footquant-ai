/**
 * Política de cuota diaria del proveedor (docs/API_INTEGRATION.md §5).
 *
 * - `limit`: solicitudes por día del plan contratado.
 * - `reserved`: reserva de seguridad; solo la prioridad `high` puede consumirla.
 *
 * El día de cuota se calcula en UTC: la zona horaria del reinicio del proveedor no está
 * documentada (❓). La reconciliación con `/status` corrige el contador hacia arriba.
 */
export type QuotaPriority = 'normal' | 'high';

export interface QuotaPolicy {
  readonly dailyLimit: number;
  readonly safetyReserve: number;
}

export interface QuotaSnapshot {
  readonly provider: string;
  /** Medianoche UTC del día de cuota. */
  readonly day: Date;
  readonly used: number;
  readonly limit: number;
  readonly reserved: number;
}

export class InvalidQuotaPolicyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidQuotaPolicyError';
  }
}

export function createQuotaPolicy(dailyLimit: number, safetyReserve: number): QuotaPolicy {
  if (!Number.isInteger(dailyLimit) || dailyLimit < 1) {
    throw new InvalidQuotaPolicyError('El límite diario debe ser un entero positivo');
  }
  if (!Number.isInteger(safetyReserve) || safetyReserve < 0 || safetyReserve >= dailyLimit) {
    throw new InvalidQuotaPolicyError(
      'La reserva de seguridad debe ser un entero entre 0 y el límite diario (exclusivo)',
    );
  }
  return { dailyLimit, safetyReserve };
}

/** Medianoche UTC del instante dado. */
export function quotaDay(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

/** Máximo de solicitudes usadas que admite una prioridad. */
export function ceilingFor(limit: number, reserved: number, priority: QuotaPriority): number {
  return priority === 'high' ? limit : Math.max(0, limit - reserved);
}

/** Solicitudes que aún puede consumir una prioridad (nunca negativo). */
export function remainingFor(snapshot: QuotaSnapshot, priority: QuotaPriority): number {
  return Math.max(0, ceilingFor(snapshot.limit, snapshot.reserved, priority) - snapshot.used);
}

export function assertValidCost(cost: number): void {
  if (!Number.isInteger(cost) || cost < 1) {
    throw new RangeError('El coste de cuota debe ser un entero positivo');
  }
}
