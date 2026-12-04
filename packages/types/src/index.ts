/**
 * Tipos compartidos entre apps/web y apps/api.
 * Los esquemas de validación en runtime viven en @footquant/validation;
 * aquí solo hay contratos estáticos que no necesitan validación.
 */

/** Tipo de dato de toda cifra mostrada (ADR-0008). */
export const DATA_KINDS = ['observed', 'estimate', 'simulation', 'synthetic'] as const;
export type DataKind = (typeof DATA_KINDS)[number];

/** Estado de un componente en los health checks. */
export type ComponentStatus = 'up' | 'down';

export interface ComponentHealth {
  readonly status: ComponentStatus;
  /** Latencia de la comprobación en milisegundos. */
  readonly latencyMs: number;
  /** Mensaje corto sin detalles internos (nunca stack traces ni credenciales). */
  readonly message?: string;
}

export interface ReadinessReport {
  readonly status: 'ok' | 'degraded';
  readonly checkedAt: string;
  readonly components: Readonly<Record<string, ComponentHealth>>;
}

/** Cuerpo de error RFC 9457 (application/problem+json). */
export interface ProblemDetails {
  readonly type: string;
  readonly title: string;
  readonly status: number;
  readonly detail?: string;
  readonly instance?: string;
  /** Código estable para que el cliente decida sin parsear textos. */
  readonly code: string;
  readonly requestId?: string;
  readonly errors?: ReadonlyArray<{ readonly path: string; readonly message: string }>;
}
