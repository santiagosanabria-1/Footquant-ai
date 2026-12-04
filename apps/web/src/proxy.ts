import { type NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE_NAMES } from './lib/session-cookie';

/**
 * Redirección temprana a /login si no hay cookie de sesión. Es solo una
 * optimización de UX: la validación real ocurre en la API en cada petición.
 */
export function proxy(request: NextRequest): NextResponse {
  const hasSession = SESSION_COOKIE_NAMES.some((name) => request.cookies.has(name));
  if (hasSession) return NextResponse.next();

  const login = new URL('/login', request.url);
  const target = request.nextUrl.pathname + request.nextUrl.search;
  if (target !== '/') login.searchParams.set('next', target);
  return NextResponse.redirect(login);
}

export const config = {
  // Todo salvo login, el proxy /api, assets de Next y archivos estáticos.
  matcher: ['/((?!login|api|_next/static|_next/image|favicon.ico|.*\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)'],
};
