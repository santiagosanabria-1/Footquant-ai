import { describe, expect, it } from 'vitest';
import { Argon2PasswordHasher } from './argon2-password-hasher.js';

describe('Argon2PasswordHasher', () => {
  const hasher = new Argon2PasswordHasher();

  it('genera hashes argon2id con los parámetros de OWASP y los verifica', async () => {
    const hash = await hasher.hash('marea-azul-sobre-el-estadio');
    expect(hash).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
    expect(await hasher.verify(hash, 'marea-azul-sobre-el-estadio')).toBe(true);
    expect(await hasher.verify(hash, 'otra-contraseña-cualquiera')).toBe(false);
  });

  it('un hash malformado nunca autentica', async () => {
    expect(await hasher.verify('no-es-un-hash', 'x')).toBe(false);
  });
});
