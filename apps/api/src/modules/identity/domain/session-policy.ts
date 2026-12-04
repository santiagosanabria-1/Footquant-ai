/** Políticas de sesión y bloqueo (docs/SECURITY.md §1). Funciones puras: el reloj se inyecta. */

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** Caducidad por inactividad. */
export const SESSION_IDLE_TIMEOUT_MS = 12 * HOUR;
/** Caducidad absoluta desde el inicio de sesión. */
export const SESSION_ABSOLUTE_TIMEOUT_MS = 7 * 24 * HOUR;
/** Frecuencia máxima con la que se actualiza `last_seen_at` (evita una escritura por petición). */
export const SESSION_TOUCH_INTERVAL_MS = 5 * MINUTE;

/** Intentos fallidos consecutivos permitidos antes de bloquear la cuenta. */
export const MAX_FAILED_LOGINS = 5;
const BASE_LOCK_MS = 15 * MINUTE;
const MAX_LOCK_MS = 24 * HOUR;

export interface SessionTimes {
  readonly expiresAt: Date;
  readonly lastSeenAt: Date;
  readonly revokedAt: Date | null;
}

export function sessionExpiry(createdAt: Date): Date {
  return new Date(createdAt.getTime() + SESSION_ABSOLUTE_TIMEOUT_MS);
}

export function isSessionActive(session: SessionTimes, now: Date): boolean {
  if (session.revokedAt !== null) return false;
  if (session.expiresAt.getTime() <= now.getTime()) return false;
  return now.getTime() - session.lastSeenAt.getTime() < SESSION_IDLE_TIMEOUT_MS;
}

export function shouldTouchSession(lastSeenAt: Date, now: Date): boolean {
  return now.getTime() - lastSeenAt.getTime() >= SESSION_TOUCH_INTERVAL_MS;
}

export function isLocked(lockedUntil: Date | null, now: Date): boolean {
  return lockedUntil !== null && lockedUntil.getTime() > now.getTime();
}

/**
 * Bloqueo progresivo: a partir del 5.º fallo consecutivo, 15 min que se duplican
 * con cada fallo adicional, hasta un máximo de 24 h.
 */
export function lockUntilAfterFailure(failedCount: number, now: Date): Date | null {
  if (failedCount < MAX_FAILED_LOGINS) return null;
  const exponent = Math.min(failedCount - MAX_FAILED_LOGINS, 10);
  const duration = Math.min(BASE_LOCK_MS * 2 ** exponent, MAX_LOCK_MS);
  return new Date(now.getTime() + duration);
}
