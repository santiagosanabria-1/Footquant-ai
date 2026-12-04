import { describe, expect, it } from 'vitest';
import { InvalidEnvironmentError, parseEnv } from './env.js';

const valid = {
  WEB_ORIGIN: 'http://localhost:3000',
  DATABASE_URL: 'postgresql://user:secret@localhost:5432/footquant',
  REDIS_URL: 'redis://:secret@localhost:6379/0',
  ANALYTICS_ENGINE_URL: 'http://localhost:8000',
  ANALYTICS_ENGINE_TOKEN: 'x'.repeat(32),
};

describe('parseEnv', () => {
  it('aplica valores por defecto y convierte tipos', () => {
    const env = parseEnv({ ...valid, API_PORT: '4100', API_FOOTBALL_KEY: '' });
    expect(env.API_PORT).toBe(4100);
    expect(env.NODE_ENV).toBe('development');
    expect(env.LOG_LEVEL).toBe('info');
    expect(env.API_FOOTBALL_KEY).toBeUndefined();
  });

  it('falla indicando la variable, sin filtrar su valor', () => {
    const secret = 'mysql://root:topsecret@db/x';
    try {
      parseEnv({ ...valid, DATABASE_URL: secret, ANALYTICS_ENGINE_TOKEN: 'corto' });
      expect.unreachable('debía fallar');
    } catch (error) {
      expect(error).toBeInstanceOf(InvalidEnvironmentError);
      const message = (error as Error).message;
      expect(message).toContain('DATABASE_URL');
      expect(message).toContain('ANALYTICS_ENGINE_TOKEN');
      expect(message).not.toContain('topsecret');
    }
  });

  it('exige las variables obligatorias', () => {
    expect(() => parseEnv({})).toThrow(InvalidEnvironmentError);
  });
});
