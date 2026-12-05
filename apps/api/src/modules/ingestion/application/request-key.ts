import { createHash } from 'node:crypto';

export type RequestParams = Readonly<Record<string, string | number | boolean>>;

/**
 * Forma canónica de una petición: endpoint + parámetros ordenados por nombre.
 * Sirve como clave de deduplicación y de caché; dos peticiones equivalentes producen la misma.
 */
export function canonicalRequest(endpoint: string, params: RequestParams): string {
  const query = Object.keys(params)
    .sort()
    .map((key) => `${encodeURIComponent(key)}=${encodeURIComponent(String(params[key]))}`)
    .join('&');
  return query ? `${endpoint}?${query}` : endpoint;
}

/** Hash para `api_request_log.params_hash` (64 caracteres hex). */
export function hashRequestParams(params: RequestParams): string {
  return createHash('sha256').update(canonicalRequest('', params)).digest('hex');
}
