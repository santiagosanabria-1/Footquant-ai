import { Inject, Injectable, Logger } from '@nestjs/common';
import { z } from 'zod';
import {
  API_REQUEST_LOG,
  type ApiRequestLog,
} from '../../application/ports/api-request-log.port.js';
import { PROVIDER_CACHE, type ProviderCache } from '../../application/ports/provider-cache.port.js';
import {
  PROVIDER_RATE_LIMITER,
  type ProviderRateLimiter,
} from '../../application/ports/provider-rate-limiter.port.js';
import { QUOTA_LEDGER, type QuotaLedger } from '../../application/ports/quota-ledger.port.js';
import {
  canonicalRequest,
  hashRequestParams,
  type RequestParams,
} from '../../application/request-key.js';
import {
  InvalidResponseError,
  ProviderUnavailableError,
  QuotaExhaustedError,
} from '../../domain/errors.js';
import type { QuotaPriority } from '../../domain/quota.js';
import { backoffDelay, type BackoffOptions } from '../resilience/backoff.js';
import { CircuitBreaker, type CircuitBreakerOptions } from '../resilience/circuit-breaker.js';
import { SingleFlight } from '../resilience/single-flight.js';
import { INGESTION_RUNTIME, type IngestionRuntime } from '../runtime.js';

export const API_FOOTBALL_CLIENT_CONFIG = Symbol('API_FOOTBALL_CLIENT_CONFIG');

export interface ApiFootballClientConfig {
  readonly provider: string;
  /** Sin clave el cliente no llama al proveedor (falla con `missing_api_key`). */
  readonly apiKey: string | undefined;
  /** Base verificada: https://v3.football.api-sports.io/ (docs/API_INTEGRATION.md §2). */
  readonly baseUrl: string;
  readonly timeoutMs: number;
  /** Intentos totales por petición (cada intento reserva cuota). */
  readonly maxAttempts: number;
  readonly backoff: BackoffOptions;
  readonly breaker: CircuitBreakerOptions;
}

export interface ProviderRequest<T> {
  /** Ruta sin query, p. ej. `/fixtures`. */
  readonly endpoint: `/${string}`;
  readonly params: RequestParams;
  /** Esquema del campo `response` (contrato verificado). Sin `transform`: se reaplica a la caché. */
  readonly schema: z.ZodType<T>;
  readonly priority: QuotaPriority;
  /** 0 = no cachear. */
  readonly cacheTtlSeconds: number;
  /** Coste de cuota por intento. `/status` no consume cuota (0). */
  readonly quotaCost?: 0 | 1;
}

export interface ProviderPaging {
  readonly current: number;
  readonly total: number;
}

export interface ProviderResult<T> {
  readonly data: T;
  readonly results: number;
  readonly paging: ProviderPaging | null;
  readonly fromCache: boolean;
}

/** Sobre común de todas las respuestas (verificado con la documentación oficial). */
const envelopeSchema = z.object({
  get: z.string(),
  parameters: z.union([z.array(z.unknown()), z.record(z.string(), z.unknown())]),
  // El formato de `errors` en fallo no está documentado (❓): array u objeto.
  errors: z.union([z.array(z.unknown()), z.record(z.string(), z.unknown())]),
  results: z.number().int().nonnegative(),
  paging: z.object({ current: z.number().int(), total: z.number().int() }).optional(),
  response: z.unknown(),
});

interface CachedEnvelope {
  readonly response: unknown;
  readonly results: number;
  readonly paging: ProviderPaging | null;
}

const cachedEnvelopeSchema = z.object({
  response: z.unknown(),
  results: z.number().int().nonnegative(),
  paging: z.object({ current: z.number().int(), total: z.number().int() }).nullable(),
});

/** Resultado de un intento HTTP, antes de decidir si se reintenta. */
type AttemptOutcome =
  | { kind: 'ok'; status: number; body: unknown }
  | { kind: 'retryable'; status: number | null; code: string; cause?: unknown }
  | { kind: 'fatal'; status: number | null; code: string; error: Error };

const RETRYABLE_STATUS = (status: number) => status === 429 || status === 499 || status >= 500;

function intHeader(headers: Headers, name: string): number | null {
  const raw = headers.get(name);
  if (raw === null || !/^\d+$/.test(raw.trim())) return null;
  return Number.parseInt(raw, 10);
}

function zodDetails(error: z.ZodError): string[] {
  return error.issues
    .slice(0, 10)
    .map((issue) => `${issue.path.join('.') || '(raíz)'}: ${issue.message}`);
}

/**
 * Cliente de API-Football con el pipeline de resiliencia (docs/API_INTEGRATION.md §3):
 * dedupe → caché → [por intento: circuit breaker → limitador por minuto → reserva de cuota
 * → HTTP con timeout] → reintento con backoff → validación Zod. Cada intento, acierto de
 * caché o rechazo local queda en `api_request_log`.
 *
 * La reserva de cuota va justo antes de la llamada HTTP (después del breaker y del limitador)
 * para no gastar cuota en intentos que nunca salen del proceso.
 */
@Injectable()
export class ApiFootballClient {
  private readonly logger = new Logger(ApiFootballClient.name);
  private readonly singleFlight = new SingleFlight();
  private readonly breaker: CircuitBreaker;

  constructor(
    @Inject(API_FOOTBALL_CLIENT_CONFIG) private readonly config: ApiFootballClientConfig,
    @Inject(QUOTA_LEDGER) private readonly ledger: QuotaLedger,
    @Inject(API_REQUEST_LOG) private readonly requestLog: ApiRequestLog,
    @Inject(PROVIDER_CACHE) private readonly cache: ProviderCache,
    @Inject(PROVIDER_RATE_LIMITER) private readonly rateLimiter: ProviderRateLimiter,
    @Inject(INGESTION_RUNTIME) private readonly runtime: IngestionRuntime,
  ) {
    this.breaker = new CircuitBreaker(config.breaker, runtime.nowMs);
  }

  get circuitState() {
    return this.breaker.state;
  }

  get<T>(request: ProviderRequest<T>): Promise<ProviderResult<T>> {
    const key = canonicalRequest(request.endpoint, request.params);
    // La prioridad forma parte de la clave: una petición normal no debe heredar el permiso
    // de consumir la reserva de una de prioridad alta (ni al revés).
    return this.singleFlight.run(`${request.priority}|${key}`, () => this.fetchOnce(request, key));
  }

  private async fetchOnce<T>(request: ProviderRequest<T>, key: string): Promise<ProviderResult<T>> {
    const paramsHash = hashRequestParams(request.params);

    if (request.cacheTtlSeconds > 0) {
      const cached = await this.readCache(key);
      if (cached) {
        const parsed = request.schema.safeParse(cached.response);
        if (parsed.success) {
          await this.log(request, paramsHash, {
            status: null,
            durationMs: 0,
            fromCache: true,
            cost: 0,
            code: null,
          });
          return {
            data: parsed.data,
            results: cached.results,
            paging: cached.paging,
            fromCache: true,
          };
        }
        // Una entrada que ya no valida (p. ej. cambió el esquema) se ignora y se vuelve a pedir.
        this.logger.warn({ endpoint: request.endpoint }, 'Entrada de caché inválida; se descarta');
      }
    }

    const envelope = await this.fetchWithRetries(request, paramsHash);

    const data = request.schema.safeParse(envelope.response);
    if (!data.success) {
      throw new InvalidResponseError('invalid_response', zodDetails(data.error));
    }
    const result: ProviderResult<T> = {
      data: data.data,
      results: envelope.results,
      paging: envelope.paging ?? null,
      fromCache: false,
    };
    if (request.cacheTtlSeconds > 0) {
      const value: CachedEnvelope = {
        response: envelope.response,
        results: result.results,
        paging: result.paging,
      };
      await this.cache.set(key, JSON.stringify(value), request.cacheTtlSeconds);
    }
    return result;
  }

  private async fetchWithRetries<T>(
    request: ProviderRequest<T>,
    paramsHash: string,
  ): Promise<z.infer<typeof envelopeSchema>> {
    if (!this.config.apiKey) {
      await this.log(request, paramsHash, {
        status: null,
        durationMs: 0,
        fromCache: false,
        cost: 0,
        code: 'missing_api_key',
      });
      throw new ProviderUnavailableError('missing_api_key');
    }
    const cost = request.quotaCost ?? 1;
    let lastFailure: { code: string; cause?: unknown } = { code: 'unknown' };

    for (let attempt = 0; attempt < this.config.maxAttempts; attempt += 1) {
      if (attempt > 0) {
        await this.runtime.sleep(
          backoffDelay(attempt - 1, this.config.backoff, this.runtime.random),
        );
      }

      if (!this.breaker.tryAcquire()) {
        await this.log(request, paramsHash, {
          status: null,
          durationMs: 0,
          fromCache: false,
          cost: 0,
          code: 'circuit_open',
        });
        throw new ProviderUnavailableError('circuit_open', { cause: lastFailure.cause });
      }

      try {
        await this.rateLimiter.acquire();
        if (cost > 0) await this.ledger.reserve(cost, request.priority);
      } catch (error) {
        this.breaker.release();
        const code =
          error instanceof QuotaExhaustedError
            ? 'quota_exhausted'
            : error instanceof ProviderUnavailableError
              ? error.reason
              : 'local_guard_failed';
        await this.log(request, paramsHash, {
          status: null,
          durationMs: 0,
          fromCache: false,
          cost: 0,
          code,
        });
        throw error;
      }

      const startedAt = this.runtime.nowMs();
      const outcome = await this.attempt(request);
      const durationMs = this.runtime.nowMs() - startedAt;

      if (outcome.kind === 'ok') {
        const envelope = envelopeSchema.safeParse(outcome.body);
        if (!envelope.success) {
          this.breaker.release();
          await this.log(request, paramsHash, {
            status: outcome.status,
            durationMs,
            fromCache: false,
            cost,
            code: 'invalid_envelope',
          });
          throw new InvalidResponseError('invalid_envelope', zodDetails(envelope.error));
        }
        const errors = envelope.data.errors;
        const hasErrors = Array.isArray(errors)
          ? errors.length > 0
          : Object.keys(errors).length > 0;
        if (hasErrors) {
          this.breaker.release();
          await this.log(request, paramsHash, {
            status: outcome.status,
            durationMs,
            fromCache: false,
            cost,
            code: 'provider_errors',
          });
          // Solo las claves: los mensajes del proveedor no se propagan tal cual.
          const keys = Array.isArray(errors) ? [`${errors.length} errores`] : Object.keys(errors);
          throw new InvalidResponseError('provider_errors', keys);
        }
        this.breaker.recordSuccess();
        await this.log(request, paramsHash, {
          status: outcome.status,
          durationMs,
          fromCache: false,
          cost,
          code: null,
        });
        return envelope.data;
      }

      if (outcome.kind === 'fatal') {
        this.breaker.release();
        await this.log(request, paramsHash, {
          status: outcome.status,
          durationMs,
          fromCache: false,
          cost,
          code: outcome.code,
        });
        throw outcome.error;
      }

      this.breaker.recordFailure();
      await this.log(request, paramsHash, {
        status: outcome.status,
        durationMs,
        fromCache: false,
        cost,
        code: outcome.code,
      });
      lastFailure = { code: outcome.code, cause: outcome.cause };
    }

    throw new ProviderUnavailableError(lastFailure.code, { cause: lastFailure.cause });
  }

  /** Un intento HTTP. Nunca lanza: clasifica el resultado. */
  private async attempt<T>(request: ProviderRequest<T>): Promise<AttemptOutcome> {
    const url = new URL(request.endpoint.slice(1), this.config.baseUrl);
    for (const [name, value] of Object.entries(request.params)) {
      url.searchParams.set(name, String(value));
    }

    let response: Response;
    try {
      response = await this.runtime.fetch(url, {
        method: 'GET',
        // Único header admitido por el proveedor; la clave nunca se registra.
        headers: { 'x-apisports-key': this.config.apiKey ?? '' },
        signal: AbortSignal.timeout(this.config.timeoutMs),
      });
    } catch (error) {
      const timedOut =
        error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');
      return {
        kind: 'retryable',
        status: null,
        code: timedOut ? 'timeout' : 'network',
        cause: error,
      };
    }

    await this.observeHeaders(response.headers);
    const status = response.status;

    if (RETRYABLE_STATUS(status)) {
      await response.body?.cancel();
      return { kind: 'retryable', status, code: `http_${status}` };
    }
    if (status === 204) {
      return {
        kind: 'fatal',
        status,
        code: 'no_content',
        error: new InvalidResponseError('no_content'),
      };
    }
    if (status < 200 || status >= 300) {
      await response.body?.cancel();
      return {
        kind: 'fatal',
        status,
        code: `http_${status}`,
        error: new ProviderUnavailableError(`http_${status}`),
      };
    }
    try {
      return { kind: 'ok', status, body: await response.json() };
    } catch (error) {
      const timedOut =
        error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');
      if (timedOut) return { kind: 'retryable', status, code: 'timeout', cause: error };
      return {
        kind: 'fatal',
        status,
        code: 'invalid_json',
        error: new InvalidResponseError('invalid_json'),
      };
    }
  }

  /** Reconcilia la cuota diaria y adapta el ritmo por minuto con las cabeceras del proveedor. */
  private async observeHeaders(headers: Headers): Promise<void> {
    const perMinute = intHeader(headers, 'X-RateLimit-Limit');
    if (perMinute !== null) this.rateLimiter.observeProviderLimit(perMinute);

    const dailyLimit = intHeader(headers, 'x-ratelimit-requests-limit');
    const dailyRemaining = intHeader(headers, 'x-ratelimit-requests-remaining');
    if (
      dailyLimit !== null &&
      dailyRemaining !== null &&
      dailyLimit > 0 &&
      dailyRemaining <= dailyLimit
    ) {
      try {
        await this.ledger.reconcile({ used: dailyLimit - dailyRemaining, limit: dailyLimit });
      } catch (error) {
        this.logger.warn({ err: error }, 'No se pudo reconciliar la cuota con las cabeceras');
      }
    }
  }

  private async readCache(key: string): Promise<CachedEnvelope | null> {
    const raw = await this.cache.get(key);
    if (raw === null) return null;
    let json: unknown;
    try {
      json = JSON.parse(raw);
    } catch (error) {
      this.logger.warn({ err: error }, 'Entrada de caché no es JSON; se descarta');
      return null;
    }
    const parsed = cachedEnvelopeSchema.safeParse(json);
    return parsed.success ? parsed.data : null;
  }

  /** El registro nunca tumba la petición, pero su fallo se deja en el log. */
  private async log<T>(
    request: ProviderRequest<T>,
    paramsHash: string,
    entry: {
      status: number | null;
      durationMs: number;
      fromCache: boolean;
      cost: number;
      code: string | null;
    },
  ): Promise<void> {
    try {
      await this.requestLog.record({
        provider: this.config.provider,
        endpoint: request.endpoint,
        paramsHash,
        statusCode: entry.status,
        durationMs: entry.durationMs,
        fromCache: entry.fromCache,
        quotaCost: entry.cost,
        errorCode: entry.code,
        requestedAt: new Date(this.runtime.nowMs()),
      });
    } catch (error) {
      this.logger.error(
        { err: error, endpoint: request.endpoint },
        'No se pudo escribir api_request_log',
      );
    }
  }
}
