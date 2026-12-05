import { describe, expect, it } from 'vitest';
import { canonicalRequest, hashRequestParams } from './request-key.js';

describe('clave canónica de petición', () => {
  it('ordena los parámetros y es estable', () => {
    expect(canonicalRequest('/fixtures', { season: 2026, league: 39 })).toBe(
      '/fixtures?league=39&season=2026',
    );
    expect(canonicalRequest('/fixtures', { league: 39, season: 2026 })).toBe(
      canonicalRequest('/fixtures', { season: 2026, league: 39 }),
    );
  });

  it('sin parámetros devuelve solo el endpoint', () => {
    expect(canonicalRequest('/status', {})).toBe('/status');
  });

  it('codifica valores para que no colisionen', () => {
    expect(canonicalRequest('/fixtures', { ids: '1-2-3', x: 'a&b=c' })).toBe(
      '/fixtures?ids=1-2-3&x=a%26b%3Dc',
    );
  });

  it('el hash es SHA-256 hex de 64 caracteres e independiente del orden', () => {
    const a = hashRequestParams({ league: 39, season: 2026 });
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(hashRequestParams({ season: 2026, league: 39 })).toBe(a);
    expect(hashRequestParams({ league: 39, season: 2025 })).not.toBe(a);
  });
});
