export const PROVIDER_RATE_LIMITER = Symbol('PROVIDER_RATE_LIMITER');

/** Ritmo por minuto hacia el proveedor (evita el bloqueo del firewall por picos). */
export interface ProviderRateLimiter {
  /** Espera hasta tener turno; lanza `ProviderUnavailableError` si no puede garantizarlo. */
  acquire(): Promise<void>;
  /** Ajusta el ritmo a la baja según `X-RateLimit-Limit` informado por el proveedor. */
  observeProviderLimit(perMinute: number): void;
}
