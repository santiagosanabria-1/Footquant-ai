/**
 * Nombres de la cookie de sesión que emite la API (ver apps/api auth-cookies.ts):
 * `__Host-fq_session` con HTTPS (producción) y `fq_session` en desarrollo HTTP.
 * La web nunca lee su valor: solo comprueba su presencia para redirigir pronto.
 */
export const SESSION_COOKIE_NAMES = ['__Host-fq_session', 'fq_session'] as const;
