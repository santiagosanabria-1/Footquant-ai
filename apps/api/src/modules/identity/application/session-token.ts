import { createHash, randomBytes } from 'node:crypto';

/** Token opaco de 256 bits en base64url; en la base de datos solo se guarda su SHA-256 (ADR-0004). */
export function generateSessionToken(): { token: string; tokenHash: string } {
  const token = randomBytes(32).toString('base64url');
  return { token, tokenHash: hashSessionToken(token) };
}

export function hashSessionToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

/** Formato de los tokens emitidos: 43 caracteres base64url. Descarta basura sin tocar la BD. */
export function looksLikeSessionToken(value: string): boolean {
  return /^[A-Za-z0-9_-]{43}$/.test(value);
}
