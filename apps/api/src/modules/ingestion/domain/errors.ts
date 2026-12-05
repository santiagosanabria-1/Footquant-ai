import type { QuotaPriority, QuotaSnapshot } from './quota.js';

/** Errores de integración con proveedores (docs/ARCHITECTURE.md §ingestion). */
export class QuotaExhaustedError extends Error {
  constructor(
    readonly priority: QuotaPriority,
    readonly snapshot: QuotaSnapshot,
  ) {
    super(
      `Cuota diaria agotada para prioridad ${priority} (${snapshot.used}/${snapshot.limit}, reserva ${snapshot.reserved})`,
    );
    this.name = 'QuotaExhaustedError';
  }
}

/**
 * El proveedor no está disponible: red, timeout, 5xx/499, 429 tras reintentos, circuito
 * abierto, limitador local caído o falta la API key. `reason` es un código estable para logs.
 */
export class ProviderUnavailableError extends Error {
  constructor(
    readonly reason: string,
    options?: { cause?: unknown },
  ) {
    super(`Proveedor no disponible (${reason})`, options);
    this.name = 'ProviderUnavailableError';
  }
}

/**
 * La respuesta no cumple el contrato verificado (Zod) o trae `errors` no vacío.
 * No se reintenta: repetir la misma petición gastaría cuota con el mismo resultado.
 */
export class InvalidResponseError extends Error {
  constructor(
    readonly reason: string,
    readonly details: readonly string[] = [],
  ) {
    super(`Respuesta inválida del proveedor (${reason})`);
    this.name = 'InvalidResponseError';
  }
}
