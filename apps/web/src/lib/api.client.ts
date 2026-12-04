import { csrfTokenResponseSchema } from '@footquant/validation';

/** Error de la API con el cuerpo problem+json ya interpretado. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

const GENERIC_MESSAGE = 'No se pudo completar la operación. Inténtalo de nuevo.';

async function csrfToken(): Promise<string> {
  const response = await fetch('/api/auth/csrf', { cache: 'no-store', credentials: 'same-origin' });
  const parsed = csrfTokenResponseSchema.safeParse(await response.json().catch(() => null));
  if (!response.ok || !parsed.success) throw new ApiError(response.status, GENERIC_MESSAGE);
  return parsed.data.csrfToken;
}

/**
 * POST desde el navegador al proxy de mismo origen (/api → API), con el token
 * CSRF de doble envío. Devuelve el JSON sin validar: lo valida quien llama.
 */
export async function apiPost(path: `/${string}`, body?: unknown): Promise<unknown> {
  const response = await fetch(`/api${path}`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      'content-type': 'application/json',
      'x-csrf-token': await csrfToken(),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (response.status === 204) return null;
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const detail =
      typeof payload === 'object' && payload !== null && 'detail' in payload && typeof payload.detail === 'string'
        ? payload.detail
        : undefined;
    throw new ApiError(response.status, response.status < 500 && detail ? detail : GENERIC_MESSAGE);
  }
  return payload;
}
