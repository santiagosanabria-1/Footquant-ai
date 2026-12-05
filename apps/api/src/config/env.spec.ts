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

  it('cuota del proveedor: valores Free por defecto y reserva menor que el límite', () => {
    const env = parseEnv(valid);
    expect(env.API_FOOTBALL_DAILY_LIMIT).toBe(100);
    expect(env.API_FOOTBALL_QUOTA_RESERVE).toBe(15);
    expect(parseEnv({ ...valid, API_FOOTBALL_DAILY_LIMIT: '7500' }).API_FOOTBALL_DAILY_LIMIT).toBe(
      7500,
    );
    expect(() =>
      parseEnv({ ...valid, API_FOOTBALL_DAILY_LIMIT: '10', API_FOOTBALL_QUOTA_RESERVE: '10' }),
    ).toThrow(/API_FOOTBALL_QUOTA_RESERVE/);
  });

  it('SYNC_ENABLED es false salvo "true" explícito', () => {
    expect(parseEnv(valid).SYNC_ENABLED).toBe(false);
    expect(parseEnv({ ...valid, SYNC_ENABLED: 'true' }).SYNC_ENABLED).toBe(true);
    expect(() => parseEnv({ ...valid, SYNC_ENABLED: 'yes' })).toThrow(/SYNC_ENABLED/);
  });

  it('exige las variables obligatorias', () => {
    expect(() => parseEnv({})).toThrow(InvalidEnvironmentError);
  });
});
