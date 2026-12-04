import type { ComponentHealth, ReadinessReport } from '@footquant/types';

export interface ProbeResult {
  readonly name: string;
  readonly health: ComponentHealth;
}

/**
 * Regla de dominio: el servicio está listo solo si todos sus componentes responden.
 * Un componente caído degrada el estado; nunca se oculta.
 */
export function summarizeReadiness(results: readonly ProbeResult[], checkedAt: Date): ReadinessReport {
  const components = Object.fromEntries(results.map((r) => [r.name, r.health]));
  const allUp = results.length > 0 && results.every((r) => r.health.status === 'up');
  return {
    status: allUp ? 'ok' : 'degraded',
    checkedAt: checkedAt.toISOString(),
    components,
  };
}
