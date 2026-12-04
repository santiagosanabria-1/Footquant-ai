import type { CookieOptions, Response } from 'express';

/**
 * Nombres y atributos de las cookies (docs/SECURITY.md §1 y §3).
 * Con HTTPS se usa el prefijo `__Host-`, que el navegador solo acepta con Secure,
 * Path=/ y sin Domain; en desarrollo sobre HTTP se usa el nombre sin prefijo.
 */
export interface AuthCookieNames {
  readonly session: string;
  readonly csrf: string;
}

export function authCookieNames(secure: boolean): AuthCookieNames {
  return secure
    ? { session: '__Host-fq_session', csrf: '__Host-fq_csrf' }
    : { session: 'fq_session', csrf: 'fq_csrf' };
}

export function setSessionCookie(res: Response, secure: boolean, token: string, expiresAt: Date): void {
  res.cookie(authCookieNames(secure).session, token, {
    ...baseOptions(secure),
    httpOnly: true,
    sameSite: 'lax',
    expires: expiresAt,
  });
}

export function clearSessionCookie(res: Response, secure: boolean): void {
  res.clearCookie(authCookieNames(secure).session, { ...baseOptions(secure), httpOnly: true, sameSite: 'lax' });
}

/** Cookie CSRF legible por JS (doble envío): el cliente copia su valor en `x-csrf-token`. */
export function setCsrfCookie(res: Response, secure: boolean, token: string): void {
  res.cookie(authCookieNames(secure).csrf, token, { ...baseOptions(secure), httpOnly: false, sameSite: 'strict' });
}

function baseOptions(secure: boolean): CookieOptions {
  return { path: '/', secure };
}

/** Lee una cookie ya parseada por cookie-parser, solo si es un string. */
export function readCookie(cookies: unknown, name: string): string | null {
  if (typeof cookies !== 'object' || cookies === null) return null;
  const value = (cookies as Record<string, unknown>)[name];
  return typeof value === 'string' && value.length > 0 ? value : null;
}
