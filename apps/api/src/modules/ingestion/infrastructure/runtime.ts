/** Efectos del entorno que el cliente necesita; se sustituyen en tests (sin red ni esperas reales). */
export interface IngestionRuntime {
  readonly fetch: typeof fetch;
  readonly sleep: (ms: number) => Promise<void>;
  readonly random: () => number;
  readonly nowMs: () => number;
}

export const INGESTION_RUNTIME = Symbol('INGESTION_RUNTIME');

export const systemRuntime: IngestionRuntime = {
  fetch: (input, init) => fetch(input, init),
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  random: Math.random,
  nowMs: Date.now,
};
