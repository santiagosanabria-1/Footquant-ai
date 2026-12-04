import { describe, expect, it } from 'vitest';
import { loginRequestSchema } from './auth.js';

describe('loginRequestSchema', () => {
  it('normaliza el email a minúsculas y sin espacios', () => {
    const parsed = loginRequestSchema.parse({ email: '  Owner@Example.COM ', password: 'x' });
    expect(parsed.email).toBe('owner@example.com');
  });

  it('rechaza emails no válidos y contraseñas vacías o demasiado largas', () => {
    expect(loginRequestSchema.safeParse({ email: 'no-es-email', password: 'x' }).success).toBe(false);
    expect(loginRequestSchema.safeParse({ email: 'a@b.co', password: '' }).success).toBe(false);
    expect(loginRequestSchema.safeParse({ email: 'a@b.co', password: 'x'.repeat(129) }).success).toBe(false);
  });

  it('rechaza campos de tipo incorrecto', () => {
    expect(loginRequestSchema.safeParse({ email: ['a@b.co'], password: 1 }).success).toBe(false);
  });
});
