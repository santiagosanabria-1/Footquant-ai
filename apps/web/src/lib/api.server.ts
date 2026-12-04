import { readinessReportSchema, type ReadinessReportDto } from '@footquant/validation';

/** URL interna de la API; solo se usa en el servidor (nunca NEXT_PUBLIC_*). */
const API_INTERNAL_URL = process.env['API_INTERNAL_URL'] ?? 'http://localhost:4000';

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
