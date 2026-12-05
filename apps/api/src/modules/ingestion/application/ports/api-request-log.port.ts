export const API_REQUEST_LOG = Symbol('API_REQUEST_LOG');

/** Una fila por intento (incluidos aciertos de caché y errores). Nunca contiene credenciales. */
export interface ApiRequestLogEntry {
  readonly provider: string;
  readonly endpoint: string;
  /** SHA-256 hex de los parámetros canónicos (ver `hashRequestParams`). */
  readonly paramsHash: string;
  readonly statusCode: number | null;
  readonly durationMs: number;
  readonly fromCache: boolean;
  readonly quotaCost: number;
  readonly errorCode: string | null;
  readonly requestedAt: Date;
}

export interface ApiRequestLog {
  record(entry: ApiRequestLogEntry): Promise<void>;
}
