export interface BackoffOptions {
  readonly baseMs: number;
  readonly maxMs: number;
}

/** Backoff exponencial con "full jitter": espera aleatoria en [0, min(max, base·2^n)]. */
export function backoffDelay(retry: number, options: BackoffOptions, random: () => number): number {
  const ceiling = Math.min(options.maxMs, options.baseMs * 2 ** retry);
  return Math.floor(random() * ceiling);
}
