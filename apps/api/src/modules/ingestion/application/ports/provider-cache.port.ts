export const PROVIDER_CACHE = Symbol('PROVIDER_CACHE');

/** Caché de respuestas ya validadas del proveedor, por clave canónica. */
export interface ProviderCache {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ttlSeconds: number): Promise<void>;
}
