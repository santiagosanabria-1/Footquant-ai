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

  it('rechaza caracteres de control que el navegador eliminaría (/\\t/host → //host)', () => {
    for (const value of ['/\t/evil.example', '/\n/evil.example', '/\r\n/evil.example', '/\u0000/evil.example', '/\u007f/evil.example']) {
      expect(safeNextPath(value)).toBe('/');
    }
  });

  it('conserva query y hash de rutas internas', () => {
    expect(safeNextPath('/partidos?liga=1#hoy')).toBe('/partidos?liga=1#hoy');
  });

  it('no redirige de vuelta al login', () => {
    expect(safeNextPath('/login?next=/')).toBe('/');
  });
});
