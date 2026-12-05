import type { QuotaPriority, QuotaSnapshot } from '../../domain/quota.js';

export const QUOTA_LEDGER = Symbol('QUOTA_LEDGER');

/**
 * Contador atómico de la cuota diaria. Se reserva por intento (un reintento consume cuota)
 * y antes de la llamada HTTP: si no hay cupo, falla con `QuotaExhaustedError`.
 */
export interface QuotaLedger {
  reserve(cost: number, priority: QuotaPriority): Promise<QuotaSnapshot>;
  /**
   * Ajusta el contador con lo que informa el proveedor (`/status` o cabeceras).
   * Solo corrige hacia arriba: nunca se asume más cupo que el contado localmente.
   */
  reconcile(observed: { used: number; limit: number }): Promise<QuotaSnapshot>;
  snapshot(): Promise<QuotaSnapshot>;
}
