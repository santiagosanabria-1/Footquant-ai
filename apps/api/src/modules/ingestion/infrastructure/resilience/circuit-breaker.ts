export interface CircuitBreakerOptions {
  /** Fallos consecutivos que abren el circuito. */
  readonly failureThreshold: number;
  /** Tiempo abierto antes de permitir una sonda (half-open). */
  readonly openMs: number;
}

export type CircuitState = 'closed' | 'open' | 'half-open';

/**
 * Circuit breaker por proceso. Cerrado → abierto tras N fallos consecutivos;
 * pasado `openMs` deja pasar una sola sonda: si va bien se cierra, si falla se reabre.
 */
export class CircuitBreaker {
  private failures = 0;
  private openedAt: number | null = null;
  private probing = false;

  constructor(
    private readonly options: CircuitBreakerOptions,
    private readonly now: () => number,
  ) {}

  get state(): CircuitState {
    if (this.openedAt === null) return 'closed';
    return this.now() - this.openedAt >= this.options.openMs ? 'half-open' : 'open';
  }

  /** true si se puede intentar ahora. En half-open solo concede una sonda a la vez. */
  tryAcquire(): boolean {
    const state = this.state;
    if (state === 'closed') return true;
    if (state === 'open' || this.probing) return false;
    this.probing = true;
    return true;
  }

  recordSuccess(): void {
    this.failures = 0;
    this.openedAt = null;
    this.probing = false;
  }

  recordFailure(): void {
    this.probing = false;
    this.failures += 1;
    if (this.openedAt !== null || this.failures >= this.options.failureThreshold) {
      this.openedAt = this.now();
    }
  }

  /** Libera la sonda sin juzgar al proveedor (p. ej. respuesta inválida o cuota agotada). */
  release(): void {
    this.probing = false;
  }
}
