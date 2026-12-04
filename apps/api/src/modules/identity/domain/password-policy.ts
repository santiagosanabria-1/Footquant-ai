/**
 * Política de contraseñas al crearlas (docs/SECURITY.md §1): 12-128 caracteres,
 * no estar en la lista de comunes y no contener la parte local del email.
 */
export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;

/** Muestra de contraseñas muy comunes de 12+ caracteres (las más cortas ya fallan por longitud). */
const COMMON_PASSWORDS = new Set([
  '123456789012',
  '1234567890123',
  'qwertyuiopas',
  'qwertyuiop123',
  'password1234',
  'password12345',
  'passwordpassword',
  'contraseña123',
  'contrasena123',
  'contraseña1234',
  'iloveyou1234',
  'administrator',
  'administrador',
  'futbol123456',
  'football1234',
  'welcome12345',
  'letmein12345',
  'aaaaaaaaaaaa',
  '111111111111',
  '000000000000',
]);

export type PasswordViolation = 'too_short' | 'too_long' | 'common' | 'contains_email';

export const PASSWORD_VIOLATION_MESSAGES: Record<PasswordViolation, string> = {
  too_short: `Debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres`,
  too_long: `Debe tener como máximo ${PASSWORD_MAX_LENGTH} caracteres`,
  common: 'Es una contraseña demasiado común',
  contains_email: 'No debe contener tu email',
};

export function validatePassword(password: string, email: string): PasswordViolation[] {
  const violations: PasswordViolation[] = [];
  // Se cuentan caracteres percibidos (grafemas), no unidades UTF-16 ni bytes.
  const length = Array.from(new Intl.Segmenter().segment(password)).length;
  if (length < PASSWORD_MIN_LENGTH) violations.push('too_short');
  if (length > PASSWORD_MAX_LENGTH) violations.push('too_long');
  if (COMMON_PASSWORDS.has(password.toLowerCase())) violations.push('common');
  const localPart = email.split('@')[0]?.toLowerCase() ?? '';
  if (localPart.length >= 4 && password.toLowerCase().includes(localPart)) {
    violations.push('contains_email');
  }
  return violations;
}
