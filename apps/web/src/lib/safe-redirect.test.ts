import { describe, expect, it } from 'vitest';
import { safeNextPath } from './safe-redirect';

describe('safeNextPath', () => {
  it('acepta rutas internas', () => {
    expect(safeNextPath('/sistema-diseno')).toBe('/sistema-diseno');
    expect(safeNextPath('/partidos?fecha=2026-12-04')).toBe('/partidos?fecha=2026-12-04');
  });

  it('rechaza destinos externos o ambiguos', () => {
    for (const value of [null, undefined, '', 'https://evil.example', '//evil.example', '/\\evil.example', 'javascript:alert(1)']) {
      expect(safeNextPath(value)).toBe('/');
    }
  });

  it('no redirige de vuelta al login', () => {
    expect(safeNextPath('/login?next=/')).toBe('/');
  });
});
