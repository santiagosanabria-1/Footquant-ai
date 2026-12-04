/** Puerto: comprobación de una dependencia de infraestructura. */
export interface HealthProbe {
  readonly name: string;
  /** Debe resolver si la dependencia responde y rechazar en caso contrario. */
  check(signal: AbortSignal): Promise<void>;
}

export const HEALTH_PROBES = Symbol('HEALTH_PROBES');
