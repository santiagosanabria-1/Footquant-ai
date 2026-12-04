/**
 * Destino interno tras iniciar sesión. Solo rutas relativas de esta web:
 * descarta URLs absolutas, `//host` y variantes con barra invertida (open redirect).
 */
export function safeNextPath(value: string | null | undefined): string {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return '/';
  if (value.startsWith('/login')) return '/';
  return value;
}
