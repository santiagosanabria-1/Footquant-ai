import 'server-only';
import { cookies } from 'next/headers';
import { readinessReportSchema, type ReadinessReportDto } from '@footquant/validation';
import type { z } from 'zod';

/** URL interna de la API; solo se usa en el servidor (nunca NEXT_PUBLIC_*). */
const API_INTERNAL_URL = process.env['API_INTERNAL_URL'] ?? 'http://localhost:4000';
const TIMEOUT_MS = 5_000;

export type ApiFailure = 'unauthenticated' | 'forbidden' | 'unreachable' | 'invalid-response' | 'server-error';

export type ApiResult<T> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly reason: ApiFailure };

/**
 * GET a la API reenviando las cookies del usuario (la sesión es HttpOnly; el
 * servidor de Next actúa en su nombre). La respuesta se valida con Zod.
 */
export async function apiGet<TSchema extends z.ZodType>(
  path: `/${string}`,
  schema: TSchema,
): Promise<ApiResult<z.output<TSchema>>> {
  const cookieHeader = (await cookies()).toString();
  let response: Response;
  try {
    response = await fetch(new URL(`/v1${path}`, API_INTERNAL_URL), {
      cache: 'no-store',
      headers: { accept: 'application/json', ...(cookieHeader ? { cookie: cookieHeader } : {}) },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    return { ok: false, reason: 'unreachable' };
  }
  if (response.status === 401) return { ok: false, reason: 'unauthenticated' };
  if (response.status === 403) return { ok: false, reason: 'forbidden' };
  if (!response.ok) return { ok: false, reason: 'server-error' };

  const parsed = schema.safeParse(await response.json().catch(() => null));
  return parsed.success ? { ok: true, data: parsed.data } : { ok: false, reason: 'invalid-response' };
}

export type ReadinessResult =
  | { readonly ok: true; readonly report: ReadinessReportDto }
  | { readonly ok: false; readonly reason: 'unreachable' | 'invalid-response' };

export async function fetchReadiness(): Promise<ReadinessResult> {
  let response: Response;
  try {
    response = await fetch(new URL('/health/ready', API_INTERNAL_URL), {
      cache: 'no-store',
      signal: AbortSignal.timeout(3_000),
    });
  } catch {
    return { ok: false, reason: 'unreachable' };
  }
  // 503 también trae un informe válido (estado degradado).
  const parsed = readinessReportSchema.safeParse(await response.json().catch(() => null));
  return parsed.success ? { ok: true, report: parsed.data } : { ok: false, reason: 'invalid-response' };
}
