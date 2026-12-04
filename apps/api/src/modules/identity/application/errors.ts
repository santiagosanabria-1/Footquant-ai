/** Credenciales inválidas, cuenta bloqueada o inactiva: siempre el mismo mensaje genérico. */
export class InvalidCredentialsError extends Error {
  constructor() {
    super('Email o contraseña incorrectos');
    this.name = 'InvalidCredentialsError';
  }
}

export class TooManyLoginAttemptsError extends Error {
  constructor() {
    super('Demasiados intentos. Espera unos minutos antes de volver a intentarlo.');
    this.name = 'TooManyLoginAttemptsError';
  }
}

export class WeakPasswordError extends Error {
  constructor(readonly reasons: readonly string[]) {
    super(`Contraseña no válida: ${reasons.join('; ')}`);
    this.name = 'WeakPasswordError';
  }
}
