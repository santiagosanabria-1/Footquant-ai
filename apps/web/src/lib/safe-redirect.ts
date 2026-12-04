/** Origen ficticio para resolver rutas relativas sin depender de `window` (sirve en servidor y cliente). */
const BASE = 'http://footquant.invalid';

/**
 * Destino interno tras iniciar sesión. Solo rutas de esta web: se resuelve como URL y se exige
 * el mismo origen, así que `//host`, barras invertidas, esquemas y caracteres de control
 * (que los navegadores eliminan, p. ej. `/\t/host` → `//host`) no producen un open redirect.
 */
export function safeNextPath(value: string | null | undefined): string {
  if (!value || !value.startsWith('/') || /[\u0000-\u001f\u007f\\]/.test(value)) return '/';

  let url: URL;
  try {
    url = new URL(value, BASE);
  } catch {
    return '/';
  }
  if (url.origin !== BASE || url.pathname.startsWith('//')) return '/';
  if (url.pathname === '/login' || url.pathname.startsWith('/login/')) return '/';
  return `${url.pathname}${url.search}${url.hash}`;
}
