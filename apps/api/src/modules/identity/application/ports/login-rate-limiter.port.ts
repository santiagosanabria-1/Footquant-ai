export const LOGIN_RATE_LIMITER = Symbol('LOGIN_RATE_LIMITER');

/** Limitador de intentos de inicio de sesión por origen (IP), independiente del bloqueo por cuenta. */
export interface LoginRateLimiter {
  /** Registra un intento y devuelve false si el origen superó el límite. */
  consume(key: string): Promise<boolean>;
}
