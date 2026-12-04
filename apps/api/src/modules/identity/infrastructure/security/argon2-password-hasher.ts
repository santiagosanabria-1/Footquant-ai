import { Injectable } from '@nestjs/common';
import { type Algorithm, hash, verify } from '@node-rs/argon2';
import type { PasswordHasher } from '../../application/ports/password-hasher.port.js';

/** `Algorithm.Argon2id` es un const enum ambiental: no se puede leer con isolatedModules. */
const ARGON2ID = 2 as Algorithm;

/** argon2id con los parámetros mínimos de OWASP: m=19 MiB, t=2, p=1 (docs/SECURITY.md §1). */
export const ARGON2_OPTIONS = { algorithm: ARGON2ID, memoryCost: 19_456, timeCost: 2, parallelism: 1 };

@Injectable()
export class Argon2PasswordHasher implements PasswordHasher {
  hash(password: string): Promise<string> {
    return hash(password, ARGON2_OPTIONS);
  }

  async verify(passwordHash: string, password: string): Promise<boolean> {
    try {
      return await verify(passwordHash, password);
    } catch {
      // Un hash malformado en la BD nunca autentica; no es un error del cliente.
      return false;
    }
  }
}
